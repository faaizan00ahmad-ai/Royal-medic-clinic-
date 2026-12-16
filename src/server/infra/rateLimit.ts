import "server-only";
import { db } from "./db";
import { sha256Hex } from "./crypto";

/**
 * Postgres fixed-window rate limiter (architecture.md §8.3). Keys never hold raw IPs
 * or emails: callers pass hashed identifiers via `rlKey`.
 */
export async function hit(
  key: string,
  limit: number,
  windowSec: number,
): Promise<{ ok: boolean; count: number }> {
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 1);
  return { ok: count <= limit, count };
}

/** Seconds until the current fixed window for `kind` resets (persona 8: tell people how long to wait). */
export function secondsUntilReset(kind: keyof typeof LIMITS, now = Date.now()): number {
  const win = LIMITS[kind][1];
  return Math.max(1, win - (Math.floor(now / 1000) % win));
}

export function rlKey(kind: string, id: string): string {
  return `${kind}:${sha256Hex(id + (process.env.IP_HASH_SALT ?? "")).slice(0, 32)}`;
}

/** Limits in one place (architecture.md §8.3). */
export const LIMITS = {
  loginIp: [200, 900], // ceiling for one IP (a clinic shares one public IP)
  loginIpAccount: [10, 900], // per account from one IP
  loginAccount: [5, 900],
  holdIp: [20, 600],
  // A browser re-picking a time releases its own hold first. Holds made without a live hold
  // (new browser, cleared cookies, scripts) are capped so one IP cannot sit on the diary.
  holdNewIp: [4, 1200],
  submitIp: [10, 3600],
  submitIpDay: [6, 86400],
  contactIp: [5, 3600],
  manageIp: [60, 600],
  availabilityIp: [120, 60],
  uploadIp: [30, 3600],
} as const satisfies Record<string, readonly [number, number]>;

export async function limit(kind: keyof typeof LIMITS, id: string): Promise<boolean> {
  const [max, win] = LIMITS[kind];
  // E2E test runs only; refused at boot in production (env.ts) and ignored there anyway.
  if (process.env.E2E === "true" && process.env.NODE_ENV !== "production") return true;
  // Local development: everyone on this machine shares one IP bucket (several testers, e2e), so
  // limits are 50x looser outside production. Production limits are unchanged.
  // V-8: RATE_LIMIT_STRICT=true applies the real production limits locally (for verification).
  const strict = process.env.NODE_ENV === "production" || process.env.RATE_LIMIT_STRICT === "true";
  const factor = strict ? 1 : 50;
  return (await hit(rlKey(kind, id), max * factor, win)).ok;
}
