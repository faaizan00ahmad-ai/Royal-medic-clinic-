"use server";
import { cookies } from "next/headers";
import { after } from "next/server";
import { type z } from "zod";
import { createHold, extendHold, findHold, releaseHoldByToken, submitBooking } from "@/server/domain/booking";
import { serviceBySlug } from "@/server/domain/availability";
import { patientsForEmail, requestCode, verifyCode, type KnownPatient } from "@/server/domain/patients";
import { resolveForService, type ResolvedQuestionnaire } from "@/server/domain/questionnaires/resolve";
import { isDomainError } from "@/server/domain/errors";
import { checkRate, clientIpHash } from "@/server/domain/security";
import { kickJobs } from "@/server/domain/jobs";
import { signedCookie, readSignedCookie } from "@/server/infra/cookies";
import { BookingSubmitSchema, HoldRequestSchema, OtpRequestSchema, OtpVerifySchema } from "@/lib/schemas/booking";
import { fieldErrors } from "@/lib/schemas/patient";
import { errorCopy, type ActionResult } from "@/lib/errors";
import { log } from "@/server/infra/logger";

const HOLD_COOKIE = "rm_hold";
const PV_COOKIE = "rm_pv";

function fail(e: unknown): Extract<ActionResult, { ok: false }> {
  if (isDomainError(e)) return { ok: false, error: e.code, message: e.code === "VALIDATION" && e.message !== "VALIDATION" ? e.message : errorCopy(e.code), fields: e.fields };
  log.error("book.action_failed", { err: e });
  return { ok: false, error: "UNKNOWN", message: errorCopy("UNKNOWN") };
}

export interface HoldView {
  expiresAt: string;
  startsAt: string;
  doctorName: string;
  serviceSlug: string;
}

export async function holdSlot(input: z.input<typeof HoldRequestSchema>): Promise<ActionResult<HoldView>> {
  const parsed = HoldRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "VALIDATION", message: errorCopy("SLOT_INVALID") };
  if (!(await checkRate("holdIp"))) return { ok: false, error: "RATE_LIMITED", message: errorCopy("RATE_LIMITED") };
  try {
    const svc = await serviceBySlug(parsed.data.serviceSlug);
    if (!svc || !svc.bookableOnline) return { ok: false, error: "NOT_BOOKABLE", message: errorCopy("NOT_BOOKABLE") };
    const jar = await cookies();
    const hold = await createHold({
      serviceId: svc.id,
      doctorId: parsed.data.doctorId,
      start: new Date(parsed.data.start),
      previousToken: jar.get(HOLD_COOKIE)?.value,
    });
    jar.set(HOLD_COOKIE, hold.token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 3600 });
    const view = await findHold(hold.token);
    return {
      ok: true,
      data: { expiresAt: hold.expiresAt.toISOString(), startsAt: hold.startsAt.toISOString(), doctorName: view?.doctor.name ?? "", serviceSlug: svc.slug },
    };
  } catch (e) {
    return fail(e);
  }
}

export async function releaseHold(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(HOLD_COOKIE)?.value;
  if (token) await releaseHoldByToken(token);
  jar.delete(HOLD_COOKIE);
}

export async function extendMyHold(): Promise<ActionResult<{ expiresAt: string }>> {
  const token = (await cookies()).get(HOLD_COOKIE)?.value;
  const next = token ? await extendHold(token) : null;
  if (!next) return { ok: false, error: "HOLD_EXPIRED", message: errorCopy("HOLD_EXPIRED") };
  return { ok: true, data: { expiresAt: next.toISOString() } };
}

export async function sendCode(email: string): Promise<ActionResult<{ devCode?: string }>> {
  const parsed = OtpRequestSchema.safeParse({ email });
  if (!parsed.success) return { ok: false, error: "VALIDATION", message: "Please enter a valid email address.", fields: { email: "Please enter a valid email address." } };
  const token = (await cookies()).get(HOLD_COOKIE)?.value;
  if (!(await findHold(token))) return { ok: false, error: "HOLD_EXPIRED", message: errorCopy("HOLD_EXPIRED") };
  let devCode: string | undefined;
  try {
    devCode = (await requestCode(parsed.data.email, await clientIpHash())).devCode;
  } catch (e) {
    if (isDomainError(e) && e.code === "RATE_LIMITED") return { ok: false, error: "RATE_LIMITED", message: errorCopy("RATE_LIMITED") };
    log.error("book.action_failed", { err: e });
  }
  // Same answer whether or not the email is known (no account enumeration).
  return { ok: true, data: devCode ? { devCode } : {} };
}

export async function checkCode(email: string, code: string): Promise<ActionResult<{ patients: KnownPatient[] }>> {
  const parsed = OtpVerifySchema.safeParse({ email, code });
  if (!parsed.success) return { ok: false, error: "CODE_INVALID", message: errorCopy("CODE_INVALID") };
  if (!(await verifyCode(parsed.data.email, parsed.data.code))) return { ok: false, error: "CODE_INVALID", message: errorCopy("CODE_INVALID") };
  await signedCookie(PV_COOKIE, { e: parsed.data.email }, 30 * 60);
  return { ok: true, data: { patients: await patientsForEmail(parsed.data.email) } };
}

export async function loadQuestionnaires(): Promise<ActionResult<{ questionnaires: ResolvedQuestionnaire[] }>> {
  const hold = await findHold((await cookies()).get(HOLD_COOKIE)?.value);
  if (!hold) return { ok: false, error: "HOLD_EXPIRED", message: errorCopy("HOLD_EXPIRED") };
  return { ok: true, data: { questionnaires: await resolveForService(hold.serviceId) } };
}

export async function submit(payload: unknown): Promise<ActionResult<{ redirect: string }>> {
  const parsed = BookingSubmitSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "VALIDATION", message: errorCopy("VALIDATION"), fields: fieldErrors(parsed.error) };
  if (!(await checkRate("submitIp"))) return { ok: false, error: "RATE_LIMITED", message: errorCopy("RATE_LIMITED") };
  const jar = await cookies();
  const holdToken = jar.get(HOLD_COOKIE)?.value;
  if (!holdToken) return { ok: false, error: "HOLD_EXPIRED", message: errorCopy("HOLD_EXPIRED") };
  const pv = await readSignedCookie<{ e: string }>(PV_COOKIE);
  if (!pv?.e) return { ok: false, error: "EMAIL_NOT_VERIFIED", message: errorCopy("EMAIL_NOT_VERIFIED") };
  try {
    const res = await submitBooking(parsed.data, { holdToken, verifiedEmail: pv.e, actor: { type: "PATIENT", ipHash: await clientIpHash() } });
    after(kickJobs);
    if (res.kind === "confirmed") {
      jar.delete(HOLD_COOKIE);
      return { ok: true, data: { redirect: res.manageUrl } };
    }
    return { ok: true, data: { redirect: res.url } };
  } catch (e) {
    return fail(e);
  }
}
