import "server-only";
/**
 * Clinician view + Socrates export seam (architecture.md §5.10). Decrypts questionnaire
 * answers only for permitted staff (OWNER; DOCTOR own patients; ADMIN if enabled) and
 * audits every view and export.
 */
import { db } from "@/server/infra/db";
import { decrypt, decryptJson, sha256Hex } from "@/server/infra/crypto";
import { getSetting } from "@/server/infra/settings";
import { dbDateToStr, fmtWhen } from "@/lib/time";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan, canViewClinical } from "../staff/permissions";
import { uploadName } from "../uploads";
import { renderPacketPdf } from "./pdf";

export interface ClinicalPacketV1 {
  schema: "royalmedics.clinical-packet/1";
  generatedAt: string;
  clinic: { name: string; address: string; eircode: string };
  appointment: {
    reference: string;
    startsAt: string;
    startsAtLocal: string;
    service: string;
    doctor: { name: string; imcNumber: string | null };
    channel: string;
  };
  patient: {
    firstName: string;
    lastName: string;
    preferredName?: string;
    dateOfBirth: string;
    sexAtBirth: string;
    mobile: string;
    email: string;
    address: string;
    eircode: string;
    gp?: string;
    cover?: string;
    guardian?: string;
    emergencyContact?: string;
    language?: string;
  };
  questionnaires: {
    key: string;
    title: string;
    version: number;
    submittedAt: string;
    flags: { label: string; severity: string; message: string }[];
    items: { label: string; type: string; value: string }[];
  }[];
  attachments: { id: string; fileName: string; mimeType: string; sizeBytes: number; sha256: string }[];
}

/** Adapter interface for future live integrations (Socrates API/HL7/FHIR, if approved). */
export interface ClinicalSystemAdapter {
  id: string;
  label: string;
  deliver(packet: ClinicalPacketV1): Promise<{ status: "SENT" | "DOWNLOAD"; externalRef?: string }>;
}
export const ManualDownloadAdapter: ClinicalSystemAdapter = {
  id: "socrates-manual",
  label: "Download for Socrates (PDF/JSON)",
  deliver: async () => ({ status: "DOWNLOAD" }),
};

interface StoredAnswers {
  v: string;
  items: { key: string; label: string; type: string; value: unknown; valueLabel?: string }[];
  flags?: { key: string; severity: string; message: string }[];
}

async function loadAuthorized(actor: Actor, appointmentId: string) {
  const user = assertCan(actor, "clinical.view");
  const a = await db.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      patient: true,
      doctor: true,
      location: true,
      responses: {
        include: { version: { include: { questionnaire: true } } },
        orderBy: { submittedAt: "asc" },
      },
      uploads: { where: { deletedAt: null, status: "CLEAN" } },
    },
  });
  if (!a || !a.patient) throw new DomainError("NOT_FOUND");
  const clinical = await getSetting("clinical");
  if (!canViewClinical(user, a.doctorId, clinical.adminCanViewClinical)) throw new DomainError("FORBIDDEN");
  return a;
}

export async function buildClinicalPacket(
  actor: Actor,
  appointmentId: string,
  purpose: "view" | "export",
): Promise<ClinicalPacketV1> {
  const a = await loadAuthorized(actor, appointmentId);
  const p = a.patient!;
  let cover: string | undefined;
  if (p.coverType && p.coverType !== "NONE") {
    let details = "";
    if (p.coverDetailsEnc)
      try {
        details = decrypt(p.coverDetailsEnc, `Patient:${p.id}:coverDetails`).toString("utf8");
      } catch {
        details = "(unreadable)";
      }
    cover = `${p.coverType.replace(/_/g, " ").toLowerCase()}${details ? `: ${details}` : ""}`;
  }
  const packet: ClinicalPacketV1 = {
    schema: "royalmedics.clinical-packet/1",
    generatedAt: new Date().toISOString(),
    clinic: {
      name: a.location.name,
      address: [a.location.addressLine1, a.location.addressLine2, a.location.town].filter(Boolean).join(", "),
      eircode: a.location.eircode,
    },
    appointment: {
      reference: a.reference,
      startsAt: a.startsAt.toISOString(),
      startsAtLocal: fmtWhen(a.startsAt, a.location.timezone),
      service: a.serviceName,
      doctor: { name: a.doctor.name, imcNumber: a.doctor.imcNumber },
      channel: a.channel,
    },
    patient: {
      firstName: p.firstName,
      lastName: p.lastName,
      ...(p.preferredName ? { preferredName: p.preferredName } : {}),
      dateOfBirth: dbDateToStr(p.dateOfBirth),
      sexAtBirth: p.sexAtBirth,
      mobile: p.mobile,
      email: p.email,
      address: [p.addressLine1, p.addressLine2, p.town, p.county].filter(Boolean).join(", "),
      eircode: p.eircode,
      ...(p.gpName || p.gpPractice ? { gp: [p.gpName, p.gpPractice].filter(Boolean).join(", ") } : {}),
      ...(cover ? { cover } : {}),
      ...(p.guardianName
        ? {
            guardian:
              `${p.guardianName} (${p.guardianRelationship ?? "guardian"}) ${p.guardianPhone ?? ""} ${p.guardianEmail ?? ""}`.trim(),
          }
        : {}),
      ...(p.emergencyContactName
        ? { emergencyContact: `${p.emergencyContactName} ${p.emergencyContactPhone ?? ""}`.trim() }
        : {}),
      ...(p.preferredLanguage || p.interpreterRequired
        ? {
            language: `${p.preferredLanguage ?? "English"}${p.interpreterRequired ? " (interpreter requested)" : ""}`,
          }
        : {}),
    },
    questionnaires: a.responses.map((r) => {
      const data = decryptJson<StoredAnswers>(r.answersEnc, `QuestionnaireResponse:${a.id}:${r.versionId}`);
      const labels = new Map(data.items.map((i) => [i.key, i.label]));
      const uploadsById = new Map(a.uploads.map((u) => [u.id, uploadName(u)]));
      return {
        key: r.version.questionnaire.key,
        title: r.version.questionnaire.title,
        version: r.version.version,
        submittedAt: r.submittedAt.toISOString(),
        flags: (data.flags ?? []).map((f) => ({
          label: labels.get(f.key) ?? f.key,
          severity: f.severity,
          message: f.message,
        })),
        items: data.items.map((i) => ({
          label: i.label,
          type: i.type,
          value:
            i.type === "FILE" && Array.isArray(i.value)
              ? (i.value as string[]).map((id) => uploadsById.get(id) ?? "file").join(", ")
              : (i.valueLabel ?? String(i.value)),
        })),
      };
    }),
    attachments: a.uploads.map((u) => ({
      id: u.id,
      fileName: uploadName(u),
      mimeType: u.mimeType,
      sizeBytes: u.sizeBytes,
      sha256: u.sha256,
    })),
  };
  if (purpose === "view")
    await audit(db, actor, "questionnaire.view", {
      entityType: "Appointment",
      entityId: a.id,
      summary: `Viewed health information for ${a.reference}`,
    });
  return packet;
}

/** Socrates seam: PDF or JSON packet for manual import. Recorded in ExternalExport + audit. */
export async function exportClinicalPacket(actor: Actor, appointmentId: string, format: "pdf" | "json") {
  const packet = await buildClinicalPacket(actor, appointmentId, "export");
  const bytes =
    format === "json"
      ? Buffer.from(JSON.stringify(packet, null, 2), "utf8")
      : Buffer.from(await renderPacketPdf(packet));
  const userId = actor.type === "USER" ? actor.user.id : "system";
  await db.$transaction(async (tx) => {
    await tx.externalExport.create({
      data: {
        appointmentId,
        target: ManualDownloadAdapter.id,
        format,
        sha256: sha256Hex(bytes),
        createdById: userId,
      },
    });
    await audit(tx, actor, "clinical.export", {
      entityType: "Appointment",
      entityId: appointmentId,
      summary: `Exported clinical packet (${format.toUpperCase()}) for ${packet.appointment.reference}`,
    });
  });
  return {
    bytes,
    filename: `${packet.appointment.reference}-${packet.patient.lastName.replace(/[^A-Za-z-]/g, "")}.${format}`,
  };
}

export async function markFiledInSocrates(actor: Actor, appointmentId: string) {
  await loadAuthorized(actor, appointmentId);
  await db.$transaction(async (tx) => {
    await tx.appointment.update({ where: { id: appointmentId }, data: { filedInSocratesAt: new Date() } });
    await audit(tx, actor, "clinical.filed", {
      entityType: "Appointment",
      entityId: appointmentId,
      summary: "Marked as filed in Socrates",
    });
  });
}
