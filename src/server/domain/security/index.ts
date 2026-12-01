import "server-only";
/** Request-level guards exposed to the app layer (rate limits keyed by hashed IP). */
import { limit, secondsUntilReset, type LIMITS } from "@/server/infra/rateLimit";
import { rateLimitedCopy } from "@/lib/errors";
import { clientIp, clientIpHash, sameOrigin } from "@/server/infra/request";

export async function checkRate(kind: keyof typeof LIMITS, extraKey?: string): Promise<boolean> {
  const ip = await clientIp();
  return limit(kind, extraKey ? `${extraKey}` : ip);
}

export { clientIpHash, sameOrigin };

/** Message for a refused request, including how long to wait (persona 8). */
export function rateLimitMessage(kind: keyof typeof LIMITS): string {
  return rateLimitedCopy(secondsUntilReset(kind));
}

/** True only in development with the console email provider (no real emails are sent). */
export async function devEmailMode(): Promise<boolean> {
  const { env } = await import("@/server/infra/env");
  const { devEmailShortcutsEnabled } = await import("@/server/infra/email");
  return devEmailShortcutsEnabled(env());
}
