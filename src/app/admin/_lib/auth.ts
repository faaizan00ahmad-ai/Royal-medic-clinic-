import "server-only";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { loadSession, SESSION_COOKIE, type SessionInfo } from "@/server/domain/staff/auth";
import { can, type Permission } from "@/server/domain/staff/permissions";
import { auditDenied, type Actor } from "@/server/domain/audit";
import { clientIpHash } from "@/server/domain/security";

/** V-2 / ADM-02 AC2: every denied staff attempt is audit-logged. */
export async function auditForbidden(session: SessionInfo, permission: string) {
  await auditDenied({ type: "USER", user: session.user, ipHash: await clientIpHash() }, permission);
}

export interface StaffContext {
  session: SessionInfo;
  actor: Actor & { type: "USER" };
  user: SessionInfo["user"];
}

/** Every admin page/action calls this. Redirects to sign-in / 2FA, 403 without permission. */
export async function requireStaff(permission?: Permission): Promise<StaffContext> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await loadSession(token);
  if (!session) redirect("/admin/login");
  if (session.needs2fa) redirect("/admin/login/2fa");
  if (session.needsEnrol) redirect("/admin/setup-2fa");
  if (permission && !can(session.user, permission)) {
    await auditForbidden(session, permission);
    forbidden();
  }
  return {
    session,
    user: session.user,
    actor: { type: "USER", user: session.user, ipHash: await clientIpHash() },
  };
}

/** For actions: same checks but returns null instead of redirecting. */
export async function staffOrNull(permission?: Permission): Promise<StaffContext | null> {
  const session = await loadSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session || session.needs2fa || session.needsEnrol) return null;
  if (permission && !can(session.user, permission)) {
    await auditForbidden(session, permission);
    return null;
  }
  return {
    session,
    user: session.user,
    actor: { type: "USER", user: session.user, ipHash: await clientIpHash() },
  };
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 3600, // the DB session also expires (security.sessionMaxHours, default 8)
  });
}
