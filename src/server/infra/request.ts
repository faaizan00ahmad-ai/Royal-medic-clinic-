import "server-only";
import { headers } from "next/headers";
import { sha256Hex } from "./crypto";

/** Client IP from the platform proxy headers (Vercel sets x-forwarded-for). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "0.0.0.0";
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
