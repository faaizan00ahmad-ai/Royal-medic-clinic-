import "server-only";
/** Data export (CSV/JSON), subject access export and erasure-by-anonymisation (architecture.md §9.5). */
import { zipSync, strToU8 } from "fflate";
import { db } from "@/server/infra/db";
import { decrypt, decryptJson } from "@/server/infra/crypto";
import { storage } from "@/server/infra/storage";
import { csvRows } from "@/lib/format";
import { dbDateToStr, fmtWhen } from "@/lib/time";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan } from "../staff/permissions";
import { uploadName } from "../uploads";
import { getSetting } from "@/server/infra/settings";

export type ExportKind = "appointments" | "patients" | "enquiries" | "payments" | "audit";

export async function exportCsv(actor: Actor, kind: ExportKind, q?: string): Promise<string> {
  assertCan(actor, kind === "audit" ? "audit.view" : "export.data");
  let rows: unknown[][];
  if (kind === "appointments") {
    const list = await db.appointment.findMany({
      where: { status: { notIn: ["HELD", "EXPIRED"] } },
      orderBy: { startsAt: "desc" },
      include: { patient: true, doctor: true },
    });
    rows = [
      [
        "Reference",
        "Starts (Irish time)",
        "Patient",
        "Date of birth",
        "Service",
        "Doctor",
        "Status",
        "Source",
        "Payment",
        "Price EUR",
      ],
      ...list.map((a) => [
        a.reference,
        fmtWhen(a.startsAt),
        a.patient ? `${a.patient.firstName} ${a.patient.lastName}` : "",
        a.patient ? dbDateToStr(a.patient.dateOfBirth) : "",
        a.serviceName,
        a.doctor.name,
        a.status,
        a.source,
        a.paymentStatus,
        (a.priceCents / 100).toFixed(2),
      ]),
    ];
  } else if (kind === "patients") {
    const list = await db.patient.findMany({ where: { anonymisedAt: null }, orderBy: [{ lastName: "asc" }] });
    rows = [
      [
        "First name",
        "Surname",
        "Date of birth",
        "Sex at birth",
        "Mobile",
        "Email",
        "Address",
        "Town",
        "Eircode",
        "GP",
        "Marketing opt-in",
        "Created",
      ],
      ...list.map((p) => [
        p.firstName,
        p.lastName,
        dbDateToStr(p.dateOfBirth),
        p.sexAtBirth,
        p.mobile,
        p.email,
        [p.addressLine1, p.addressLine2].filter(Boolean).join(", "),
        p.town,
        p.eircode,
        [p.gpName, p.gpPractice].filter(Boolean).join(", "),
        p.marketingOptIn ? "yes" : "no",
        p.createdAt.toISOString(),
      ]),
    ];
  } else if (kind === "enquiries") {
    const list = await db.enquiry.findMany({ orderBy: { createdAt: "desc" } });
    rows = [
      ["Name", "Email", "Phone", "Received", "Status", "Message"],
      ...list.map((e) => [e.name, e.email, e.phone ?? "", e.createdAt.toISOString(), e.status, e.message]),
    ];
  } else if (kind === "payments") {
    const list = await db.payment.findMany({
      orderBy: { createdAt: "desc" },
      include: { appointment: true, receipts: true },
    });
    rows = [
      ["Appointment", "Provider", "Status", "Amount EUR", "Refunded EUR", "Method", "Paid at", "Receipt"],
      ...list.map((p) => [
        p.appointment.reference,
        p.provider,
        p.status,
        (p.amountCents / 100).toFixed(2),
        (p.refundedCents / 100).toFixed(2),
        p.method ?? "",
        p.paidAt?.toISOString() ?? "",
        p.receipts.map((r) => r.number).join(" "),
      ]),
    ];
  } else {
    const list = await db.auditLog.findMany({
      where: q
        ? { OR: [{ summary: { contains: q, mode: "insensitive" } }, { action: { contains: q } }] }
        : {},
      orderBy: { id: "desc" },
      take: 20_000,
      include: { user: { select: { name: true } } },
    });
    rows = [
      ["When", "Who", "Action", "Summary", "Entity"],
      ...list.map((r) => [
        r.at.toISOString(),
        r.user?.name ?? r.actorType,
        r.action,
        r.summary,
        `${r.entityType ?? ""} ${r.entityId ?? ""}`.trim(),
      ]),
    ];
  }
  await audit(db, actor, "export.csv", {
    summary: `Downloaded ${kind} export (CSV, ${rows.length - 1} rows)`,
  });
  return csvRows(rows);
}

interface StoredAnswers {
  items: { label: string; valueLabel?: string; value: unknown }[];
}

/** Everything we hold about one patient: JSON + decrypted answers + their uploaded files, as a zip. */
export async function subjectAccessZip(
  actor: Actor,
  patientId: string,
): Promise<{ zip: Uint8Array; filename: string; clinicalIncluded: boolean }> {
  const user = assertCan(actor, "privacy.manage");
  // B2: health answers and documents need clinical permission (OWNER, or ADMIN only when the
  // owner has enabled "Admin role may view health answers").
  const clinicalIncluded =
    user.role === "OWNER" || (user.role === "ADMIN" && (await getSetting("clinical")).adminCanViewClinical);
  const p = await db.patient.findUnique({
    where: { id: patientId },
    include: {
      appointments: {
        include: {
          payments: { include: { refunds: true } },
          receipts: true,
          messages: { select: { kind: true, to: true, subject: true, status: true, createdAt: true } },
        },
      },
      responses: { include: { version: { include: { questionnaire: true } } } },
      uploads: { where: { deletedAt: null } },
      consents: true,
      relationships: { include: { contact: { select: { email: true, name: true } } } },
      privacyRequests: true,
    },
  });
  if (!p) throw new DomainError("NOT_FOUND");
  const responses = (clinicalIncluded ? p.responses : []).map((r) => {
    let items: { question: string; answer: string }[] = [];
    try {
      items = decryptJson<StoredAnswers>(
        r.answersEnc,
        `QuestionnaireResponse:${r.appointmentId}:${r.versionId}`,
      ).items.map((i) => ({ question: i.label, answer: i.valueLabel ?? String(i.value) }));
    } catch {
      items = [{ question: "(unreadable)", answer: "" }];
    }
    return {
      questionnaire: r.version.questionnaire.title,
      version: r.version.version,
      submittedAt: r.submittedAt,
      appointmentId: r.appointmentId,
      items,
    };
  });
  let cover: string | null = null;
  if (p.coverDetailsEnc)
    try {
      cover = decrypt(p.coverDetailsEnc, `Patient:${p.id}:coverDetails`).toString("utf8");
    } catch {
      cover = null;
    }
  const { coverDetailsEnc: _c, responses: _r, uploads, ...rest } = p;
  const data = {
    exportedAt: new Date().toISOString(),
    controller: "Royal Medics Clinic",
    patient: { ...rest, coverDetails: cover },
    ...(clinicalIncluded
      ? {}
      : {
          clinicalSectionsOmitted:
            "Health answers and documents need clinical permission: ask the owner to export them.",
        }),
    questionnaireResponses: responses,
    uploads: (clinicalIncluded ? uploads : []).map((u) => ({
      id: u.id,
      fileName: uploadName(u),
      mimeType: u.mimeType,
      sizeBytes: u.sizeBytes,
      uploadedAt: u.createdAt,
    })),
  };
  const files: Record<string, Uint8Array> = { "patient-data.json": strToU8(JSON.stringify(data, null, 2)) };
  for (const u of clinicalIncluded ? uploads : []) {
    try {
      const bytes = decrypt(
        await storage().getPrivate(u.storageKey),
        `PatientUpload:${u.storageKey}:content`,
      );
      files[`documents/${u.id}-${uploadName(u)}`] = new Uint8Array(bytes);
    } catch {
      /* missing object: listed in JSON only */
    }
  }
  await audit(db, actor, "privacy.access_export", {
    entityType: "Patient",
    entityId: p.id,
    summary: `Downloaded a subject access export (${clinicalIncluded ? "including" : "without"} health information)`,
  });
  return {
    clinicalIncluded,
    zip: zipSync(files),
    filename: `subject-access-${p.lastName.replace(/[^A-Za-z]/g, "")}-${dbDateToStr(new Date())}.zip`,
  };
}

/** Erasure by anonymisation. Appointment and payment rows stay for accounts (names removed). */
export async function anonymisePatient(actor: Actor, patientId: string, reason: string) {
  assertCan(actor, "privacy.manage");
  if (reason.trim().length < 3)
    throw new DomainError("VALIDATION", "Record why (e.g. the request reference).");
  const p = await db.patient.findUnique({ where: { id: patientId }, include: { uploads: true } });
  if (!p || p.anonymisedAt) throw new DomainError("NOT_FOUND");
  for (const u of p.uploads)
    await storage()
      .deletePrivate(u.storageKey)
      .catch(() => undefined);
  await db.$transaction(async (tx) => {
    await tx.questionnaireResponse.deleteMany({ where: { patientId } });
    await tx.patientUpload.updateMany({ where: { patientId }, data: { deletedAt: new Date() } });
    await tx.patient.update({
      where: { id: patientId },
      data: {
        firstName: "Anonymised",
        lastName: "Patient",
        preferredName: null,
        dateOfBirth: new Date("1900-01-01T00:00:00Z"),
        email: `anonymised+${p.id}@invalid.local`,
        emailNormalized: `anonymised+${p.id}@invalid.local`,
        mobile: "",
        addressLine1: "",
        addressLine2: null,
        town: "",
        county: null,
        eircode: "",
        emergencyContactName: null,
        emergencyContactPhone: null,
        gpName: null,
        gpPractice: null,
        coverType: null,
        coverDetailsEnc: null,
        guardianName: null,
        guardianRelationship: null,
        guardianPhone: null,
        guardianEmail: null,
        preferredLanguage: null,
        marketingOptIn: false,
        anonymisedAt: new Date(),
      },
    });
    await tx.patientRelationship.deleteMany({ where: { patientId } });
    await tx.receipt.updateMany({ where: { patientId }, data: { patientName: "Anonymised" } });
    await tx.appointment.updateMany({
      where: { patientId, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] }, startsAt: { gt: new Date() } },
      data: {
        status: "CANCELLED",
        activeSlotKey: null,
        cancelledAt: new Date(),
        cancelledBy: "STAFF",
        cancelReason: "Erasure request",
      },
    });
    await audit(tx, actor, "privacy.anonymise", {
      entityType: "Patient",
      entityId: patientId,
      summary: "Anonymised a patient record (erasure request)",
      meta: { reason: reason.slice(0, 200) },
    });
  });
}

export async function listPrivacyRequests(actor: Actor) {
  assertCan(actor, "privacy.manage");
  return db.privacyRequest.findMany({ orderBy: [{ status: "asc" }, { dueAt: "asc" }], take: 100 });
}

export async function logPrivacyRequest(
  actor: Actor,
  input: {
    type: "ACCESS" | "ERASURE" | "RECTIFICATION" | "RESTRICTION" | "OBJECTION";
    requesterName: string;
    requesterEmail: string;
    notes: string;
  },
) {
  assertCan(actor, "privacy.manage");
  const received = new Date();
  const due = new Date(received);
  due.setMonth(due.getMonth() + 1);
  await db.$transaction(async (tx) => {
    const r = await tx.privacyRequest.create({ data: { ...input, dueAt: due } });
    await audit(tx, actor, "privacy.request_logged", {
      entityType: "PrivacyRequest",
      entityId: r.id,
      summary: `Logged a ${input.type.toLowerCase()} request`,
    });
  });
}

export async function setPrivacyRequestStatus(
  actor: Actor,
  id: string,
  status: "IN_PROGRESS" | "COMPLETED" | "REJECTED",
) {
  const user = assertCan(actor, "privacy.manage");
  await db.$transaction(async (tx) => {
    await tx.privacyRequest.update({
      where: { id },
      data: {
        status,
        handledById: user.id,
        completedAt: status === "COMPLETED" || status === "REJECTED" ? new Date() : null,
      },
    });
    await audit(tx, actor, "privacy.request_status", {
      entityType: "PrivacyRequest",
      entityId: id,
      summary: `Privacy request marked ${status.toLowerCase()}`,
    });
  });
}

export async function findPeople(actor: Actor, q: string) {
  assertCan(actor, "privacy.manage");
  const s = q.trim();
  if (s.length < 2) return { patients: [], enquiries: [] };
  const [patients, enquiries] = await Promise.all([
    db.patient.findMany({
      where: {
        anonymisedAt: null,
        OR: [
          { lastName: { contains: s, mode: "insensitive" } },
          { firstName: { contains: s, mode: "insensitive" } },
          { emailNormalized: { contains: s.toLowerCase() } },
          { appointments: { some: { reference: s.toUpperCase() } } },
        ],
      },
      take: 20,
      select: { id: true, firstName: true, lastName: true, dateOfBirth: true, email: true },
    }),
    db.enquiry.findMany({
      where: {
        OR: [{ name: { contains: s, mode: "insensitive" } }, { email: { contains: s.toLowerCase() } }],
      },
      take: 20,
      select: { id: true, name: true, email: true, createdAt: true },
    }),
  ]);
  return { patients, enquiries };
}
