import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isDomainError, isLockContention } from "@/server/domain/errors";
import { errorCopy } from "@/lib/errors";
import { log } from "@/server/infra/logger";
import { type LIMITS, secondsUntilReset } from "@/server/infra/rateLimit";
import { rateLimitMessage } from "@/server/domain/security";

/**
 * Mobile app API (/api/app/*). The Royal Medics Android app books through these JSON routes,
 * which call the same booking domain as the website's server actions (same holds, rules, rate
 * limits and emails). The app has no cookies: the hold token travels in the request body.
 */
export const noStore = { "Cache-Control": "no-store" };

export const HoldToken = z.string().min(20).max(200);

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, { ...init, headers: { ...noStore, ...init?.headers } });
}

export function fail(
  error: string,
  status: number,
  message = errorCopy(error),
  fields?: Record<string, string>,
) {
  return NextResponse.json({ ok: false, error, message, fields }, { status, headers: noStore });
}

/** 429 with Retry-After, so the app can say how long to wait instead of retrying at once. */
export function rateLimited(kind: keyof typeof LIMITS) {
  return NextResponse.json(
    { ok: false, error: "RATE_LIMITED", message: rateLimitMessage(kind) },
    { status: 429, headers: { ...noStore, "Retry-After": String(secondsUntilReset(kind)) } },
  );
}

export function failFrom(e: unknown, where: string) {
  if (isDomainError(e))
    return fail(
      e.code,
      e.code === "VALIDATION" ? 422 : 409,
      e.code === "VALIDATION" && e.message !== "VALIDATION" ? e.message : errorCopy(e.code),
      e.fields,
    );
  if (isLockContention(e)) return fail("SLOT_TAKEN", 409);
  log.error(`app_api.${where}_failed`, { err: e });
  return fail("UNKNOWN", 500);
}

/** JSON body, at most 64 KB. */
export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > 65_536) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
