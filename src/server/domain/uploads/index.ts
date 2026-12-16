import "server-only";
/**
 * Patient document uploads (architecture.md §9.3, research-compliance.md §6):
 * magic-byte check (JPEG/PNG/PDF only), images re-encoded with sharp (EXIF/GPS stripped,
 * polyglots neutralised), AES-256-GCM encryption, private storage under a random key.
 */
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "@/server/infra/db";
import { decrypt, encrypt, sha256Hex } from "@/server/infra/crypto";
import { storage } from "@/server/infra/storage";
import { getSetting } from "@/server/infra/settings";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan, canViewClinical } from "../staff/permissions";

export type DetectedType = "image/jpeg" | "image/png" | "application/pdf";

export function sniffType(buf: Uint8Array): DetectedType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  )
    return "image/png";
  if (buf.length >= 5 && Buffer.from(buf.subarray(0, 5)).toString("latin1") === "%PDF-")
    return "application/pdf";
  return null;
}

/** Make a display-safe file name (no paths, control chars or HTML). */
export function safeFileName(name: string, type: DetectedType): string {
  const base =
    (name.split(/[\\/]/).pop() ?? "file")
      .replace(/[^\w .()-]/g, "_")
      .replace(/\.{2,}/g, ".")
      .slice(0, 80) || "file";
  const ext = type === "application/pdf" ? ".pdf" : ".jpg";
  return base.replace(/\.[a-z0-9]{1,5}$/i, "") + ext;
}

export async function processUpload(input: {
  appointmentId: string;
  questionKey: string | null;
  fileName: string;
  bytes: Uint8Array;
}): Promise<{ id: string; name: string; size: number }> {
  const clinical = await getSetting("clinical");
  if (!clinical.uploadsEnabled) throw new DomainError("FORBIDDEN", "Uploads are switched off");
  if (input.bytes.length === 0) throw new DomainError("VALIDATION", "The file is empty.");
  const maxMB = Math.min(clinical.maxUploadMB, 4); // hosting ceiling: 4.5 MB per request
  if (input.bytes.length > maxMB * 1024 * 1024)
    throw new DomainError("VALIDATION", `Files must be ${maxMB} MB or smaller.`);
  const count = await db.patientUpload.count({
    where: { appointmentId: input.appointmentId, deletedAt: null },
  });
  if (count >= clinical.maxUploads)
    throw new DomainError("VALIDATION", `You can upload up to ${clinical.maxUploads} files.`);
  const type = sniffType(input.bytes);
  if (!type)
    throw new DomainError(
      "VALIDATION",
      "Please upload a JPEG, PNG or PDF file. (iPhone photos: share as JPEG.)",
    );

  let out: Buffer;
  let mime: DetectedType = type;
  if (type === "application/pdf") {
    const text = Buffer.from(input.bytes.subarray(0, Math.min(input.bytes.length, 2048))).toString("latin1");
    if (!text.startsWith("%PDF-")) throw new DomainError("VALIDATION", "That PDF could not be read.");
    out = Buffer.from(input.bytes);
  } else {
    try {
      out = await sharp(input.bytes, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 2560, height: 2560, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85, mozjpeg: true })
        .toBuffer();
      mime = "image/jpeg";
    } catch {
      throw new DomainError("VALIDATION", "That image could not be read. Please try another photo.");
    }
  }

  const id = randomUUID().replace(/-/g, "").slice(0, 25);
  const storageKey = `uploads/${new Date().getUTCFullYear()}/${randomUUID()}.bin`;
  const name = safeFileName(input.fileName, mime);
  const enc = encrypt(out, `PatientUpload:${storageKey}:content`);
  await storage().putPrivate(storageKey, enc.data);
  const fileNameEnc = encrypt(name, `PatientUpload:${storageKey}:fileName`);
  const row = await db.patientUpload.create({
    data: {
      id: `u${id}`,
      appointmentId: input.appointmentId,
      questionKey: input.questionKey,
      status: "CLEAN",
      storageKey,
      fileNameEnc: fileNameEnc.data,
      mimeType: mime,
      sizeBytes: out.length,
      sha256: sha256Hex(out),
      keyId: enc.keyId,
    },
  });
  return { id: row.id, name, size: out.length };
}

export async function deleteUploadForHold(appointmentId: string, uploadId: string) {
  const u = await db.patientUpload.findFirst({
    where: { id: uploadId, appointmentId, patientId: null, deletedAt: null },
  });
  if (!u) return;
  await storage()
    .deletePrivate(u.storageKey)
    .catch(() => undefined);
  await db.patientUpload.update({ where: { id: u.id }, data: { deletedAt: new Date() } });
}

export function uploadName(u: { storageKey: string; fileNameEnc: Uint8Array }): string {
  try {
    return decrypt(u.fileNameEnc, `PatientUpload:${u.storageKey}:fileName`).toString("utf8");
  } catch {
    return "file";
  }
}

/** Clinician download: permission + ownership check, audit, decrypted bytes. */
export async function downloadUpload(actor: Actor, uploadId: string) {
  const user = assertCan(actor, "clinical.view");
  const u = await db.patientUpload.findUnique({ where: { id: uploadId }, include: { appointment: true } });
  if (!u || u.deletedAt || !u.appointment) throw new DomainError("NOT_FOUND");
  const clinical = await getSetting("clinical");
  if (!canViewClinical(user, u.appointment.doctorId, clinical.adminCanViewClinical))
    throw new DomainError("FORBIDDEN");
  const bytes = decrypt(await storage().getPrivate(u.storageKey), `PatientUpload:${u.storageKey}:content`);
  await audit(db, actor, "upload.download", {
    entityType: "PatientUpload",
    entityId: u.id,
    summary: `Downloaded a patient document for ${u.appointment.reference}`,
  });
  return { bytes, mimeType: u.mimeType, name: uploadName(u) };
}
