import "server-only";
/**
 * Patients: silent matching on booking (no codes, no lookups shown to the browser),
 * opt-in "remember my details on this device" tokens and signed "book again" links.
 * Nothing here ever returns existing patient data in response to a typed email.
 */
import { db, type Tx } from "@/server/infra/db";
import { decrypt, encrypt, hmac, randomToken, safeEqual, sha256Hex } from "@/server/infra/crypto";
import { dbDateToStr, dateStrToDb } from "@/lib/time";
import type { PatientInput } from "@/lib/schemas/patient";

export const normEmail = (e: string) => e.trim().toLowerCase();
export const DEVICE_COOKIE = "rm_device";
export const DEVICE_TTL_DAYS = 90;
export const BOOK_AGAIN_TTL_DAYS = 30;

export type PatientFormPrefill = Record<string, string | boolean>;

export function prefill(p: Awaited<ReturnType<typeof db.patient.findFirstOrThrow>>): PatientFormPrefill {
  let coverDetails = "";
  if (p.coverDetailsEnc) {
    try {
      coverDetails = decrypt(p.coverDetailsEnc, `Patient:${p.id}:coverDetails`).toString("utf8");
    } catch {
      coverDetails = "";
    }
  }
  const s = (v: string | null | undefined) => v ?? "";
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    preferredName: s(p.preferredName),
    dateOfBirth: dbDateToStr(p.dateOfBirth),
    sexAtBirth: p.sexAtBirth,
    mobile: p.mobile,
    email: p.email,
    addressLine1: p.addressLine1,
    addressLine2: s(p.addressLine2),
    town: p.town,
    county: s(p.county),
    eircode: p.eircode,
    emergencyContactName: s(p.emergencyContactName),
    emergencyContactPhone: s(p.emergencyContactPhone),
    gpName: s(p.gpName),
    gpPractice: s(p.gpPractice),
    coverType: s(p.coverType) || "NONE",
    coverDetails,
    guardianName: s(p.guardianName),
    guardianRelationship: s(p.guardianRelationship),
    guardianPhone: s(p.guardianPhone),
    guardianEmail: s(p.guardianEmail),
    preferredLanguage: s(p.preferredLanguage),
    interpreterRequired: p.interpreterRequired,
  };
}

function patientData(input: PatientInput) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    preferredName: input.preferredName ?? null,
    dateOfBirth: dateStrToDb(input.dateOfBirth),
    sexAtBirth: input.sexAtBirth,
    email: input.email,
    emailNormalized: normEmail(input.email),
    mobile: input.mobile,
    addressLine1: input.addressLine1,
    addressLine2: input.addressLine2 ?? null,
    town: input.town,
    county: input.county ?? null,
    eircode: input.eircode,
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
    gpName: input.gpName ?? null,
    gpPractice: input.gpPractice ?? null,
    coverType: input.coverType,
    guardianName: input.guardianName ?? null,
    guardianRelationship: input.guardianRelationship ?? null,
    guardianPhone: input.guardianPhone ?? null,
    guardianEmail: input.guardianEmail ?? null,
    preferredLanguage: input.preferredLanguage ?? null,
    interpreterRequired: input.interpreterRequired,
  };
}

/** Create or update a patient record (encrypting cover details). */
export async function upsertPatient(tx: Tx, input: PatientInput, existingId?: string): Promise<string> {
  const data = patientData(input);
  const id = existingId
    ? (await tx.patient.update({ where: { id: existingId }, data })).id
    : (await tx.patient.create({ data })).id;
  const coverDetailsEnc = input.coverDetails
    ? encrypt(input.coverDetails, `Patient:${id}:coverDetails`).data
    : null;
  await tx.patient.update({ where: { id }, data: { coverDetailsEnc } });
  return id;
}

/** Ensure the booking contact exists and is linked to the patient. */
export async function linkContact(
  tx: Tx,
  email: string,
  name: string,
  patientId: string,
  relationship: "SELF" | "PARENT" | "GUARDIAN" | "CARER" | "SPOUSE_PARTNER" | "OTHER",
) {
  const e = normEmail(email);
  const contact = await tx.contact.upsert({
    where: { emailNormalized: e },
    update: {},
    create: { emailNormalized: e, email: e, name },
  });
  await tx.patientRelationship.upsert({
    where: { contactId_patientId: { contactId: contact.id, patientId } },
    update: {},
    create: {
      contactId: contact.id,
      patientId,
      relationship,
      isGuardian: relationship === "PARENT" || relationship === "GUARDIAN",
    },
  });
  return contact.id;
}

/**
 * Silent match on booking: same normalised email + date of birth + surname (case-insensitive).
 * The result is used only server-side; nothing about the match is returned to the client.
 */
export async function findMatchingPatient(
  tx: Tx | typeof db,
  input: Pick<PatientInput, "email" | "dateOfBirth" | "lastName">,
): Promise<string | null> {
  const rows = await tx.patient.findMany({
    where: {
      emailNormalized: normEmail(input.email),
      dateOfBirth: dateStrToDb(input.dateOfBirth),
      lastName: { equals: input.lastName.trim(), mode: "insensitive" },
      anonymisedAt: null,
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true },
    take: 1,
  });
  return rows[0]?.id ?? null;
}

/** Changed field names (for the audit log; never the values). */
export async function changedFields(tx: Tx, patientId: string, input: PatientInput): Promise<string[]> {
  const p = await tx.patient.findUniqueOrThrow({ where: { id: patientId } });
  const data = patientData(input) as Record<string, unknown>;
  return Object.keys(data).filter((k) => {
    const before = (p as Record<string, unknown>)[k];
    const after = data[k];
    return (
      (before instanceof Date ? before.toISOString() : (before ?? null)) !==
      (after instanceof Date ? after.toISOString() : (after ?? null))
    );
  });
}

// ───────────────────────── Remember-this-device tokens ─────────────────────────

/** Issue an opt-in device token (90 days). Returns the raw token for the httpOnly cookie. */
export async function issueDeviceToken(
  tx: Tx | typeof db,
  patientId: string,
  now = new Date(),
): Promise<string> {
  const raw = randomToken(32);
  await tx.deviceToken.create({
    data: {
      tokenHash: sha256Hex(raw),
      patientId,
      expiresAt: new Date(now.getTime() + DEVICE_TTL_DAYS * 86_400_000),
    },
  });
  return raw;
}

/** Prefill for this device, or null if the token is unknown, revoked or expired. */
export async function prefillFromDevice(
  raw: string | undefined,
  now = new Date(),
): Promise<PatientFormPrefill | null> {
  if (!raw || raw.length < 20 || raw.length > 100) return null;
  const t = await db.deviceToken.findUnique({
    where: { tokenHash: sha256Hex(raw) },
    include: { patient: true },
  });
  if (!t || t.revokedAt || t.expiresAt <= now || t.patient.anonymisedAt) return null;
  await db.deviceToken.update({ where: { id: t.id }, data: { lastUsedAt: now } });
  return prefill(t.patient);
}

export async function revokeDeviceToken(raw: string | undefined): Promise<void> {
  if (!raw) return;
  await db.deviceToken.updateMany({
    where: { tokenHash: sha256Hex(raw), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ───────────────────────── Signed "Book again" links ─────────────────────────

const b64u = (s: string) => Buffer.from(s, "utf8").toString("base64url");

/** HMAC(MANAGE_TOKEN_SECRET, patientId:exp) token for one patient, expiring after 30 days. */
export function signBookAgain(patientId: string, now = new Date()): string {
  const exp = Math.floor(now.getTime() / 1000) + BOOK_AGAIN_TTL_DAYS * 86_400;
  const body = b64u(`${patientId}.${exp}`);
  const sig = hmac(process.env.MANAGE_TOKEN_SECRET ?? "", `book-again:${body}`)
    .toString("base64url")
    .slice(0, 32);
  return `${body}.${sig}`;
}

export function verifyBookAgain(token: string, now = new Date()): string | null {
  const m = /^([A-Za-z0-9_-]{8,120})\.([A-Za-z0-9_-]{32})$/.exec(token);
  if (!m) return null;
  const expected = hmac(process.env.MANAGE_TOKEN_SECRET ?? "", `book-again:${m[1]}`)
    .toString("base64url")
    .slice(0, 32);
  if (!safeEqual(m[2]!, expected)) return null;
  const [patientId, exp] = Buffer.from(m[1]!, "base64url").toString("utf8").split(".");
  if (!patientId || !exp || Number(exp) * 1000 <= now.getTime()) return null;
  return patientId;
}

export async function prefillFromBookAgain(
  token: string | undefined,
  now = new Date(),
): Promise<PatientFormPrefill | null> {
  const id = token ? verifyBookAgain(token, now) : null;
  if (!id) return null;
  const p = await db.patient.findUnique({ where: { id } });
  return p && !p.anonymisedAt ? prefill(p) : null;
}

// ───────────────────────── Known-patient summary (masked) ─────────────────────────

export function maskEmail(e: string): string {
  const [u = "", d = ""] = e.split("@");
  return d ? `${u.slice(0, 1)}***@${d}` : "***";
}
export function maskPhone(p: string): string {
  return p.length > 4 ? `••• ••• ${p.slice(-3)}` : "•••";
}

export interface KnownPatientSummary {
  source: "device" | "bookAgain";
  firstName: string;
  lastName: string;
  maskedEmail: string;
  maskedMobile: string;
  /** Needed by questionnaire show-if rules (e.g. pregnancy questions). */
  sexAtBirth: string;
  dateOfBirth: string;
}

/** Resolve the patient behind a device cookie or a Book-again token (device wins). */
export async function resolveKnownPatient(
  deviceRaw: string | undefined,
  againToken: string | undefined,
  now = new Date(),
): Promise<{ patientId: string; source: "device" | "bookAgain" } | null> {
  if (deviceRaw && deviceRaw.length >= 20 && deviceRaw.length <= 100) {
    const t = await db.deviceToken.findUnique({
      where: { tokenHash: sha256Hex(deviceRaw) },
      include: { patient: { select: { anonymisedAt: true } } },
    });
    if (t && !t.revokedAt && t.expiresAt > now && !t.patient.anonymisedAt)
      return { patientId: t.patientId, source: "device" };
  }
  const id = againToken ? verifyBookAgain(againToken, now) : null;
  if (id) {
    const p = await db.patient.findUnique({ where: { id }, select: { anonymisedAt: true } });
    if (p && !p.anonymisedAt) return { patientId: id, source: "bookAgain" };
  }
  return null;
}

export async function knownPatientSummary(
  deviceRaw: string | undefined,
  againToken: string | undefined,
): Promise<KnownPatientSummary | null> {
  const k = await resolveKnownPatient(deviceRaw, againToken);
  if (!k) return null;
  const p = await db.patient.findUniqueOrThrow({ where: { id: k.patientId } });
  if (k.source === "device")
    await db.deviceToken.updateMany({
      where: { tokenHash: sha256Hex(deviceRaw ?? "") },
      data: { lastUsedAt: new Date() },
    });
  return {
    source: k.source,
    firstName: p.preferredName || p.firstName,
    lastName: p.lastName,
    maskedEmail: maskEmail(p.email),
    maskedMobile: maskPhone(p.mobile),
    sexAtBirth: p.sexAtBirth,
    dateOfBirth: dbDateToStr(p.dateOfBirth),
  };
}

export async function storedPatientPrefill(patientId: string): Promise<PatientFormPrefill> {
  return prefill(await db.patient.findUniqueOrThrow({ where: { id: patientId } }));
}

const MANDATORY_CONTACT = ["mobile", "addressLine1", "addressLine2", "town", "eircode"] as const;
const OPTIONAL_FILL = [
  "preferredName",
  "emergencyContactName",
  "emergencyContactPhone",
  "gpName",
  "gpPractice",
  "guardianName",
  "guardianRelationship",
  "guardianPhone",
  "guardianEmail",
  "preferredLanguage",
  "county",
] as const;

/**
 * Silent-match merge (architecture.md §5.6 guardrail): never overwrite stored mandatory
 * contact details with typed ones; only fill empty optional fields. Returns the names of
 * mandatory fields that differ, for a reception note.
 */
export async function mergeIntoMatched(tx: Tx, patientId: string, input: PatientInput): Promise<string[]> {
  const p = await tx.patient.findUniqueOrThrow({ where: { id: patientId } });
  const typed = patientData(input) as Record<string, unknown>;
  const stored = p as unknown as Record<string, unknown>;
  const differs = MANDATORY_CONTACT.filter(
    (k) => (typed[k] ?? "") !== "" && (stored[k] ?? "") !== (typed[k] ?? ""),
  );
  const fill: Record<string, unknown> = {};
  for (const k of OPTIONAL_FILL) if (!stored[k] && typed[k]) fill[k] = typed[k];
  if (!p.coverType && input.coverType !== "NONE") fill.coverType = input.coverType;
  if (!p.coverDetailsEnc && input.coverDetails)
    fill.coverDetailsEnc = encrypt(input.coverDetails, `Patient:${patientId}:coverDetails`).data;
  if (Object.keys(fill).length) await tx.patient.update({ where: { id: patientId }, data: fill });
  return differs;
}
