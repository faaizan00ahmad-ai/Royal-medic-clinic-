"use server";
import { cookies } from "next/headers";
import { after } from "next/server";
import { type z } from "zod";
import { createHold, extendHold, findHold, releaseHoldByToken, submitBooking } from "@/server/domain/booking";
import { serviceBySlug } from "@/server/domain/availability";
import {
  DEVICE_COOKIE,
  DEVICE_TTL_DAYS,
  resolveKnownPatient,
  revokeDeviceToken,
  storedPatientPrefill,
  type PatientFormPrefill,
} from "@/server/domain/patients";
import { resolveForService, type ResolvedQuestionnaire } from "@/server/domain/questionnaires/resolve";
import { isDomainError, isLockContention } from "@/server/domain/errors";
import { checkRate, clientIpHash, rateLimitMessage } from "@/server/domain/security";
import { kickJobs } from "@/server/domain/jobs";
import { BookingSubmitSchema, HoldRequestSchema } from "@/lib/schemas/booking";
import { fieldErrors } from "@/lib/schemas/patient";
import { errorCopy, type ActionResult } from "@/lib/errors";
import { log } from "@/server/infra/logger";

const HOLD_COOKIE = "rm_hold";

function fail(e: unknown): Extract<ActionResult, { ok: false }> {
  if (isDomainError(e))
    return {
      ok: false,
      error: e.code,
      message: e.code === "VALIDATION" && e.message !== "VALIDATION" ? e.message : errorCopy(e.code),
      fields: e.fields,
    };
  if (isLockContention(e)) return { ok: false, error: "SLOT_TAKEN", message: errorCopy("SLOT_TAKEN") };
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
  if (!(await checkRate("holdIp")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("holdIp") };
  // A-4: only a browser that already holds a live slot may swap it freely; fresh holds are capped per IP.
  const previous = (await cookies()).get(HOLD_COOKIE)?.value;
  if (!(previous && (await findHold(previous))) && !(await checkRate("holdNewIp")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("holdNewIp") };
  try {
    const svc = await serviceBySlug(parsed.data.serviceSlug);
    if (!svc || !svc.bookableOnline)
      return { ok: false, error: "NOT_BOOKABLE", message: errorCopy("NOT_BOOKABLE") };
    const jar = await cookies();
    const hold = await createHold({
      serviceId: svc.id,
      doctorId: parsed.data.doctorId,
      start: new Date(parsed.data.start),
      previousToken: jar.get(HOLD_COOKIE)?.value,
    });
    jar.set(HOLD_COOKIE, hold.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 3600,
    });
    const view = await findHold(hold.token);
    return {
      ok: true,
      data: {
        expiresAt: hold.expiresAt.toISOString(),
        startsAt: hold.startsAt.toISOString(),
        doctorName: view?.doctor.name ?? "",
        serviceSlug: svc.slug,
      },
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

/** "Update my details": full stored details for a recognised patient (device cookie or Book-again link). */
export async function loadMyDetails(againToken?: string): Promise<ActionResult<PatientFormPrefill>> {
  const k = await resolveKnownPatient(
    (await cookies()).get(DEVICE_COOKIE)?.value,
    typeof againToken === "string" ? againToken.slice(0, 200) : undefined,
  );
  if (!k)
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Your saved details are no longer available. Please enter them.",
    };
  return { ok: true, data: await storedPatientPrefill(k.patientId) };
}

/** "Not you? Forget this device": revoke the remembered-details token and clear the cookie. */
export async function forgetDevice(): Promise<void> {
  const jar = await cookies();
  await revokeDeviceToken(jar.get(DEVICE_COOKIE)?.value);
  jar.delete(DEVICE_COOKIE);
}

export async function loadQuestionnaires(): Promise<
  ActionResult<{ questionnaires: ResolvedQuestionnaire[] }>
> {
  const hold = await findHold((await cookies()).get(HOLD_COOKIE)?.value);
  if (!hold) return { ok: false, error: "HOLD_EXPIRED", message: errorCopy("HOLD_EXPIRED") };
  return { ok: true, data: { questionnaires: await resolveForService(hold.serviceId) } };
}

export async function submit(payload: unknown): Promise<ActionResult<{ redirect: string }>> {
  const parsed = BookingSubmitSchema.safeParse(payload);
  if (!parsed.success)
    return {
      ok: false,
      error: "VALIDATION",
      message: errorCopy("VALIDATION"),
      fields: fieldErrors(parsed.error),
    };
  if (!(await checkRate("submitIp")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("submitIp") };
  if (!(await checkRate("submitIpDay")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("submitIpDay") };
  const jar = await cookies();
  const holdToken = jar.get(HOLD_COOKIE)?.value;
  if (!holdToken) return { ok: false, error: "HOLD_EXPIRED", message: errorCopy("HOLD_EXPIRED") };
  const known = parsed.data.useKnown
    ? await resolveKnownPatient(jar.get(DEVICE_COOKIE)?.value, parsed.data.againToken)
    : null;
  if (parsed.data.useKnown && !known)
    return {
      ok: false,
      error: "VALIDATION",
      message: "Your saved details are no longer available. Please enter them.",
    };
  try {
    const res = await submitBooking(parsed.data, {
      holdToken,
      knownPatientId: known?.patientId,
      actor: { type: "PATIENT", ipHash: await clientIpHash() },
    });
    // Opt-in only: remember these details on this device for 90 days (revocable).
    if (res.deviceToken)
      jar.set(DEVICE_COOKIE, res.deviceToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: DEVICE_TTL_DAYS * 86_400,
      });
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
