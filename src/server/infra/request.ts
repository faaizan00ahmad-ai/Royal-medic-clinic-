import "server-only";
import { headers } from "next/headers";
import { sha256Hex } from "./crypto";

/**
 * Client IP for rate limits and audit hashes (V-1). Only headers set by a trusted proxy are used:
 *  - on Vercel: x-vercel-forwarded-for (set by the platform; client values are overwritten);
 *  - behind another proxy that overwrites X-Real-IP: set TRUST_PROXY_HEADERS=true;
 *  - local development: X-Forwarded-For/X-Real-IP if present (spoofable, dev only).
 * Otherwise a single shared bucket is used, so spoofed headers can't reset limits.
 */
export function pickClientIp(
  get: (name: string) => string | null,
  env: { VERCEL?: string; TRUST_PROXY_HEADERS?: string; NODE_ENV?: string } = process.env,
): string {
  const first = (v: string | null) => v?.split(",")[0]?.trim() || null;
  if (env.VERCEL) return first(get("x-vercel-forwarded-for")) ?? first(get("x-forwarded-for")) ?? "unknown";
  if (env.TRUST_PROXY_HEADERS === "true" || env.NODE_ENV !== "production")
    return first(get("x-real-ip")) ?? first(get("x-forwarded-for")) ?? "local";
  return "untrusted-proxy";
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return pickClientIp((n) => h.get(n));
}

export function ipHash(ip: string): string {
  return sha256Hex(ip + (process.env.IP_HASH_SALT ?? "")).slice(0, 32);
}

export async function clientIpHash(): Promise<string> {
  return ipHash(await clientIp());
}

/** CSRF guard for custom POST route handlers (server actions have their own). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const app = new URL(process.env.APP_URL ?? "http://localhost:3000");
    const o = new URL(origin);
    const host = req.headers.get("host");
    return o.host === app.host || (host !== null && o.host === host);
  } catch {
    return false;
  }
}
