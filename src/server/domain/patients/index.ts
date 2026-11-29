import "server-only";
/**
 * Returning-patient recognition by email one-time code (no passwords, no account
 * enumeration: the response is identical whether or not the email is known).
 */
import { db, type Tx } from "@/server/infra/db";
import { hmacHex, randomInt, safeEqual, decrypt, encrypt } from "@/server/infra/crypto";
import { limit } from "@/server/infra/rateLimit";
import { log } from "@/server/infra/logger";
import { dbDateToStr, dateStrToDb } from "@/lib/time";
import type { PatientInput } from "@/lib/schemas/patient";
import { sendDirect } from "../notifications";
import { DomainError } from "../errors";

const OTP_TTL_MIN = 10;
const OTP_MAX_ATTEMPTS = 5;

export const normEmail = (e: string) => e.trim().toLowerCase();
const codeHash = (email: string, code: string) => hmacHex(process.env.TOKEN_HMAC_SECRET ?? "", `${email}:${code}`);

/** Always resolves the same way; rate limits silently drop extra sends. */
export async function requestCode(email: string, ip: string): Promise<void> {
  const e = normEmail(email);
  const okEmail = await limit("otpEmail", e);
  const okIp = await limit("otpIp", ip);
  if (!okEmail || !okIp) {
    log.warn("otp.rate_limited", {});
    throw new DomainError("RATE_LIMITED");
  }
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await db.contactOtp.create({
    data: { emailNormalized: e, codeHash: codeHash(e, code), expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000) },
  });
  await sendDirect("PATIENT_OTP", e, { code });
}

export async function verifyCode(email: string, code: string): Promise<boolean> {
  const e = normEmail(email);
  if (!/^\d{6}$/.test(code)) return false;
  const otp = await db.contactOtp.findFirst({
    where: { emailNormalized: e, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) return false;
  if (!safeEqual(otp.codeHash, codeHash(e, code))) {
    await db.contactOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  await db.contactOtp.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
  return true;
}

export interface KnownPatient {
  id: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  dateOfBirth: string;
  relationship: string;
  details: PatientFormPrefill;
}

export type PatientFormPrefill = Record<string, string | boolean>;

function prefill(p: Awaited<ReturnType<typeof db.patient.findFirstOrThrow>>): PatientFormPrefill {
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

/** Patients this verified email may book for (own record + linked dependants). */
export async function patientsForEmail(email: string): Promise<KnownPatient[]> {
  const e = normEmail(email);
  const contact = await db.contact.findUnique({
    where: { emailNormalized: e },
    include: { patients: { include: { patient: true } } },
  });
  const linked = (contact?.patients ?? []).filter((r) => !r.patient.anonymisedAt);
  const direct = await db.patient.findMany({ where: { emailNormalized: e, anonymisedAt: null } });
  const seen = new Set<string>();
  const out: KnownPatient[] = [];
  for (const r of linked) {
    seen.add(r.patientId);
    out.push({ id: r.patient.id, firstName: r.patient.firstName, lastName: r.patient.lastName, preferredName: r.patient.preferredName, dateOfBirth: dbDateToStr(r.patient.dateOfBirth), relationship: r.relationship, details: prefill(r.patient) });
  }
  for (const p of direct)
    if (!seen.has(p.id))
      out.push({ id: p.id, firstName: p.firstName, lastName: p.lastName, preferredName: p.preferredName, dateOfBirth: dbDateToStr(p.dateOfBirth), relationship: "SELF", details: prefill(p) });
  return out;
}

export async function canBookFor(email: string, patientId: string): Promise<boolean> {
  return (await patientsForEmail(email)).some((p) => p.id === patientId);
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
  const coverDetailsEnc = input.coverDetails ? encrypt(input.coverDetails, `Patient:${id}:coverDetails`).data : null;
  await tx.patient.update({ where: { id }, data: { coverDetailsEnc } });
  return id;
}

/** Ensure the booking contact exists and is linked to the patient. */
export async function linkContact(tx: Tx, email: string, name: string, patientId: string, relationship: "SELF" | "PARENT" | "GUARDIAN" | "CARER" | "SPOUSE_PARTNER" | "OTHER") {
  const e = normEmail(email);
  const contact = await tx.contact.upsert({ where: { emailNormalized: e }, update: {}, create: { emailNormalized: e, email: e, name } });
  await tx.patientRelationship.upsert({
    where: { contactId_patientId: { contactId: contact.id, patientId } },
    update: {},
    create: { contactId: contact.id, patientId, relationship, isGuardian: relationship === "PARENT" || relationship === "GUARDIAN" },
  });
  return contact.id;
}
