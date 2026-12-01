import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ClinicalPacketV1 } from "./index";

/** A4 clinical packet PDF (clinic header, patient block, questionnaire Q&A, attachments). */
export async function renderPacketPdf(p: ClinicalPacketV1): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Clinical packet ${p.appointment.reference}`);
  doc.setProducer("Royal Medics");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28;
  const H = 841.89;
  const M = 48;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const navy = rgb(0.09, 0.2, 0.36);

  // WinAnsi fonts can't encode every character: replace unsupported ones.
  const clean = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF€–—’‘“”•]/g, "?");
  const wrap = (text: string, f: PDFFont, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const para of clean(text).split(/\n/)) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const test = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(test, size) > width && line) {
          out.push(line);
          line = word;
        } else line = test;
      }
      out.push(line);
    }
    return out;
  };
  const ensure = (h: number) => {
    if (y - h < M) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };
  const text = (
    t: string,
    opts: { size?: number; f?: PDFFont; color?: ReturnType<typeof rgb>; indent?: number } = {},
  ) => {
    const size = opts.size ?? 10;
    for (const line of wrap(t, opts.f ?? font, size, W - 2 * M - (opts.indent ?? 0))) {
      ensure(size + 4);
      page.drawText(line, {
        x: M + (opts.indent ?? 0),
        y: y - size,
        size,
        font: opts.f ?? font,
        color: opts.color ?? rgb(0.06, 0.1, 0.17),
      });
      y -= size + 4;
    }
  };
  const gap = (n = 8) => (y -= n);

  page.drawRectangle({ x: 0, y: H - 70, width: W, height: 70, color: navy });
  page.drawText("ROYAL MEDICS", { x: M, y: H - 42, size: 18, font: bold, color: rgb(1, 1, 1) });
  page.drawText(clean(`${p.clinic.name}, ${p.clinic.address} ${p.clinic.eircode}`), {
    x: M,
    y: H - 60,
    size: 8,
    font,
    color: rgb(0.9, 0.92, 0.96),
  });
  y = H - 90;
  text("Pre-consultation information (patient-reported). Confidential clinical record.", {
    size: 9,
    color: rgb(0.42, 0.46, 0.53),
  });
  gap();
  text(`Appointment ${p.appointment.reference}`, { size: 14, f: bold });
  text(
    `${p.appointment.startsAtLocal} · ${p.appointment.service} · ${p.appointment.doctor.name}${p.appointment.doctor.imcNumber ? ` (MCRN ${p.appointment.doctor.imcNumber})` : ""}`,
  );
  gap(12);
  text("Patient", { size: 12, f: bold });
  const pt = p.patient;
  const rows: [string, string | undefined][] = [
    ["Name", `${pt.firstName} ${pt.lastName}${pt.preferredName ? ` (prefers ${pt.preferredName})` : ""}`],
    ["Date of birth", pt.dateOfBirth],
    ["Sex at birth", pt.sexAtBirth],
    ["Mobile", pt.mobile],
    ["Email", pt.email],
    ["Address", `${pt.address} ${pt.eircode}`],
    ["Registered GP", pt.gp],
    ["Cover", pt.cover],
    ["Guardian", pt.guardian],
    ["Emergency contact", pt.emergencyContact],
    ["Language", pt.language],
  ];
  for (const [k, v] of rows) if (v) text(`${k}: ${v}`, { indent: 8 });
  for (const q of p.questionnaires) {
    gap(12);
    text(`${q.title} (v${q.version})`, { size: 12, f: bold });
    if (q.flags.length) {
      text("Safety messages shown to the patient:", { f: bold, color: rgb(0.61, 0.11, 0.17) });
      for (const f of q.flags)
        text(`• ${f.label}: ${f.message}`, { indent: 8, color: rgb(0.61, 0.11, 0.17) });
    }
    for (const i of q.items) {
      text(i.label, { f: bold, indent: 8, size: 9 });
      text(i.value, { indent: 16, size: 10 });
    }
  }
  if (p.attachments.length) {
    gap(12);
    text("Attachments (download separately from the clinician view)", { size: 12, f: bold });
    for (const a of p.attachments)
      text(
        `• ${a.fileName} (${a.mimeType}, ${Math.round(a.sizeBytes / 1024)} KB, sha256 ${a.sha256.slice(0, 16)}…)`,
        { indent: 8, size: 9 },
      );
  }
  gap(16);
  text(`Generated ${p.generatedAt} · schema ${p.schema}`, { size: 8, color: rgb(0.42, 0.46, 0.53) });
  return doc.save();
}
