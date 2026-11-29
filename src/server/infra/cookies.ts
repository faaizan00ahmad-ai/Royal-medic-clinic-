import "server-only";
/** Signed, expiring cookies (tamper-proof) for short-lived patient state such as rm_pv. */
import { cookies } from "next/headers";
import { signValue, verifyValue } from "@/server/infra/tokens";

export async function signedCookie(name: string, payload: Record<string, unknown>, ttlSec: number) {
  (await cookies()).set(name, signValue(payload, ttlSec), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ttlSec,
  });
}

export async function readSignedCookie<T extends Record<string, unknown>>(name: string): Promise<T | null> {
  return verifyValue<T>((await cookies()).get(name)?.value);
}
