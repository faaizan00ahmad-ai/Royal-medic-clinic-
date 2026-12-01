"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  beginEnrolment,
  confirmEnrolment,
  loadSession,
  SESSION_COOKIE,
  setPasswordWithToken,
  signIn,
  signOut,
  verifySecondFactor,
} from "@/server/domain/staff/auth";
import { isDomainError } from "@/server/domain/errors";
import { clientIpHash } from "@/server/domain/security";
import { setSessionCookie } from "../_lib/auth";
import { errorCopy } from "@/lib/errors";

const fstr = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v : "";
};

export type FormState = { error?: string } | null;

export async function loginAction(_s: FormState, form: FormData): Promise<FormState> {
  const p = z
    .object({ email: z.string().trim().min(1).max(200), password: z.string().min(1).max(200) })
    .safeParse({ email: form.get("email"), password: form.get("password") });
  if (!p.success) return { error: "Email, username or password is incorrect." };
  let needs2fa = false;
  try {
    const r = await signIn(p.data.email, p.data.password, {
      ipHash: await clientIpHash(),
      userAgent: (await headers()).get("user-agent") ?? "",
    });
    await setSessionCookie(r.token);
    needs2fa = r.needs2fa;
  } catch (e) {
    if (isDomainError(e) && e.code === "RATE_LIMITED") return { error: errorCopy("RATE_LIMITED") };
    return { error: "Email, username or password is incorrect." };
  }
  redirect(needs2fa ? "/admin/login/2fa" : "/admin");
}

export async function twoFactorAction(_s: FormState, form: FormData): Promise<FormState> {
  const code = fstr(form, "code");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect("/admin/login");
  try {
    const fresh = await verifySecondFactor(token, code, await clientIpHash());
    await setSessionCookie(fresh);
  } catch (e) {
    return {
      error:
        isDomainError(e) && e.code === "RATE_LIMITED"
          ? errorCopy("RATE_LIMITED")
          : "That code is not right. Try again, or use a recovery code.",
    };
  }
  redirect("/admin");
}

export async function startEnrolAction(): Promise<{ secret: string; qr: string } | null> {
  const s = await loadSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s || s.needs2fa) return null;
  const r = await beginEnrolment(s.user);
  return { secret: r.secret, qr: r.qr };
}

export async function confirmEnrolAction(
  secret: string,
  code: string,
): Promise<{ codes?: string[]; error?: string }> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = await loadSession(token);
  if (!s || !token || s.needs2fa) return { error: "Please sign in again." };
  try {
    const r = await confirmEnrolment(
      { type: "USER", user: s.user, ipHash: await clientIpHash() },
      token,
      secret,
      code,
    );
    await setSessionCookie(r.newToken);
    return { codes: r.recoveryCodes };
  } catch {
    return { error: "That code is not right. Check the time on your phone and try again." };
  }
}

export async function logoutAction() {
  const jar = await cookies();
  await signOut(jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
  redirect("/admin/login");
}

export async function setPasswordAction(_s: FormState, form: FormData): Promise<FormState> {
  const token = fstr(form, "token");
  const pw = fstr(form, "password");
  if (pw !== fstr(form, "confirm")) return { error: "The two passwords do not match." };
  try {
    await setPasswordWithToken(token, pw);
  } catch (e) {
    return { error: isDomainError(e) ? e.message : "Something went wrong." };
  }
  redirect("/admin/login?set=1");
}
