import "server-only";
import { hmac, safeEqual } from "./crypto";

/**
 * Manage-link tokens (architecture.md §5.9): base64url(appointmentId) + "." +
 * base64url(HMAC(MANAGE_TOKEN_SECRET, id + ":" + version))[0..32]. No raw token stored;
 * bumping manageTokenVersion revokes previously emailed links.
 */
const b64u = (s: string) => Buffer.from(s, "utf8").toString("base64url");

function manageSig(appointmentId: string, version: number): string {
  return hmac(process.env.MANAGE_TOKEN_SECRET ?? "", `${appointmentId}:${version}`)
    .toString("base64url")
    .slice(0, 32);
}

export function signManageToken(appointmentId: string, version: number): string {
  return `${b64u(appointmentId)}.${manageSig(appointmentId, version)}`;
}

/** Returns the appointment id if the token shape is valid; caller must then verify(). */
export function parseManageToken(token: string): { appointmentId: string; sig: string } | null {
  const m = /^([A-Za-z0-9_-]{4,80})\.([A-Za-z0-9_-]{32})$/.exec(token);
  if (!m) return null;
  const appointmentId = Buffer.from(m[1]!, "base64url").toString("utf8");
  if (!/^[a-z0-9]{10,40}$/.test(appointmentId)) return null;
  return { appointmentId, sig: m[2]! };
}

export function verifyManageToken(token: string, appointmentId: string, version: number): boolean {
  const parsed = parseManageToken(token);
  if (!parsed || parsed.appointmentId !== appointmentId) return false;
  return safeEqual(parsed.sig, manageSig(appointmentId, version));
}

/**
 * Signed, expiring cookie values (short-lived patient state). Payload is JSON,
 * not secret, but tamper-proof: base64url(json) + "." + HMAC(SESSION_SECRET).
 */
export function signValue(payload: Record<string, unknown>, ttlSec: number): string {
  const body = b64u(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = hmac(process.env.SESSION_SECRET ?? "", body).toString("base64url");
  return `${body}.${sig}`;
}

export function verifyValue<T extends Record<string, unknown>>(value: string | undefined): T | null {
  if (!value) return null;
  const [body, sig] = value.split(".");
  if (!body || !sig) return null;
  const expected = hmac(process.env.SESSION_SECRET ?? "", body).toString("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { exp?: number };
    if (typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}
