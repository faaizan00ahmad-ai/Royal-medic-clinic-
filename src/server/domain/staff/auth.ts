import "server-only";
/**
 * Staff authentication (architecture.md §8.1): bcrypt (cost 12) + DB sessions in an
 * httpOnly cookie (sha256 of the token stored), lockout, optional/mandatory TOTP with
 * recovery codes, idle + absolute expiry, session rotation after 2FA.
 */
import bcrypt from "bcryptjs";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { db } from "@/server/infra/db";
import { decrypt, encrypt, randomToken, sha256Hex } from "@/server/infra/crypto";
import { getSetting } from "@/server/infra/settings";
import { limit, secondsUntilReset } from "@/server/infra/rateLimit";
import { rateLimitedCopy } from "@/lib/errors";
import { devAllowWeakPasswords, devSkip2fa } from "@/server/infra/devflags";
import { DomainError } from "../errors";
import { audit, type Actor, type StaffUser } from "../audit";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-rm_session" : "rm_session";
// Timing-safe dummy hash so unknown emails cost the same as wrong passwords.
let dummyHash: Promise<string> | undefined;
const DUMMY_HASH = () => (dummyHash ??= bcrypt.hash("timing-equaliser-not-a-password", 12));
const MAX_FAILS = 5;
const LOCK_MIN = 15;

export interface SessionInfo {
  sessionId: string;
  user: StaffUser & { totpEnabled: boolean };
  mfaVerified: boolean;
  needs2fa: boolean;
  needsEnrol: boolean;
}

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 12);
}

const COMMON = new Set([
  "password1234",
  "123456789012",
  "qwertyuiopas",
  "royalmedics1",
  "letmein12345",
  "welcome12345",
  "iloveyou1234",
  "password123!",
]);
export function passwordProblem(pw: string): string | null {
  if (devAllowWeakPasswords()) return pw.length ? null : "Enter a password.";
  if (pw.length < 12) return "Use at least 12 characters.";
  if (pw.length > 200) return "That password is too long.";
  if (COMMON.has(pw.toLowerCase()) || /^(.)\1+$/.test(pw))
    return "That password is too common. Please choose another.";
  return null;
}

/** Verify email-or-username + password. Returns a new session token (not yet 2FA-verified). */
export async function signIn(
  email: string,
  password: string,
  meta: { ipHash: string; userAgent: string },
): Promise<{ token: string; needs2fa: boolean }> {
  const e = email.trim().toLowerCase();
  if (
    !(await limit("loginIp", meta.ipHash)) ||
    !(await limit("loginIpAccount", `${meta.ipHash}:${e}`)) ||
    !(await limit("loginAccount", e))
  )
    throw new DomainError("RATE_LIMITED", rateLimitedCopy(secondsUntilReset("loginAccount")));
  // One field accepts an email address or a username.
  const user = e.includes("@")
    ? await db.user.findUnique({ where: { email: e } })
    : await db.user.findUnique({ where: { username: e } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? (await DUMMY_HASH()));
  if (
    !user ||
    !user.passwordHash ||
    !user.active ||
    !ok ||
    (user.lockedUntil && user.lockedUntil > new Date())
  ) {
    if (user) {
      const fails = user.failedLoginCount + 1;
      await db.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: fails,
          lockedUntil: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MIN * 60_000) : user.lockedUntil,
        },
      });
      await audit(db, { type: "SYSTEM" }, fails >= MAX_FAILS ? "auth.lockout" : "auth.login.failed", {
        entityType: "User",
        entityId: user.id,
        summary: fails >= MAX_FAILS ? "Account locked after failed sign-ins" : "Failed sign-in",
      });
    }
    throw new DomainError("UNAUTHENTICATED", "Email or password is incorrect.");
  }
  const security = await getSetting("security");
  const token = randomToken(32);
  const needs2fa = !!user.totpEnabledAt && !devSkip2fa();
  await db.session.create({
    data: {
      id: sha256Hex(token),
      userId: user.id,
      mfaVerified: false,
      expiresAt: new Date(Date.now() + security.sessionMaxHours * 3_600_000),
      ipHash: meta.ipHash,
      userAgent: meta.userAgent.slice(0, 200),
    },
  });
  await db.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, ...(needs2fa ? {} : { lastLoginAt: new Date() }) },
  });
  if (!needs2fa)
    await audit(db, { type: "USER", user: toStaff(user), ipHash: meta.ipHash }, "auth.login", {
      entityType: "User",
      entityId: user.id,
      summary: "Signed in",
    });
  return { token, needs2fa };
}

function toStaff(u: {
  id: string;
  name: string;
  email: string;
  role: StaffUser["role"];
  doctorId: string | null;
}): StaffUser {
  return { id: u.id, name: u.name, email: u.email, role: u.role, doctorId: u.doctorId };
}

/** Load and validate a session (expiry, idle timeout, revocation, active user). */
export async function loadSession(token: string | undefined): Promise<SessionInfo | null> {
  if (!token) return null;
  const s = await db.session.findUnique({ where: { id: sha256Hex(token) }, include: { user: true } });
  if (!s || s.revokedAt || s.expiresAt < new Date() || !s.user.active) return null;
  const security = await getSetting("security");
  if (Date.now() - s.lastSeenAt.getTime() > security.sessionIdleMin * 60_000) {
    await db.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
    return null;
  }
  if (Date.now() - s.lastSeenAt.getTime() > 60_000)
    await db.session.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } });
  const totpEnabled = !!s.user.totpEnabledAt;
  return {
    sessionId: s.id,
    user: { ...toStaff(s.user), totpEnabled },
    mfaVerified: s.mfaVerified,
    needs2fa: totpEnabled && !s.mfaVerified && !devSkip2fa(),
    needsEnrol: !totpEnabled && security.require2fa && !devSkip2fa(),
  };
}

function totpFor(secretB32: string, email: string): TOTP {
  return new TOTP({
    issuer: "Royal Medics",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretB32),
  });
}

/** Verify a TOTP code (±1 step) or a recovery code; rotates the session id on success. */
export async function verifySecondFactor(token: string, code: string, ipHash: string): Promise<string> {
  const s = await loadSession(token);
  if (!s || !s.needs2fa) throw new DomainError("UNAUTHENTICATED");
  if (!(await limit("loginAccount", `2fa:${s.user.id}`)))
    throw new DomainError("RATE_LIMITED", rateLimitedCopy(secondsUntilReset("loginAccount")));
  const user = await db.user.findUniqueOrThrow({ where: { id: s.user.id } });
  let ok = false;
  const clean = code.replace(/\s/g, "");
  if (/^\d{6}$/.test(clean) && user.totpSecretEnc) {
    const secret = decrypt(user.totpSecretEnc, `User:${user.id}:totp`).toString("utf8");
    ok = totpFor(secret, user.email).validate({ token: clean, window: 1 }) !== null;
  } else if (/^[a-z0-9]{10}$/i.test(clean)) {
    for (const h of user.recoveryCodeHashes)
      if (await bcrypt.compare(clean.toLowerCase(), h)) {
        ok = true;
        await db.user.update({
          where: { id: user.id },
          data: { recoveryCodeHashes: user.recoveryCodeHashes.filter((x) => x !== h) },
        });
        break;
      }
  }
  if (!ok) {
    await audit(db, { type: "SYSTEM" }, "auth.2fa.failed", {
      entityType: "User",
      entityId: user.id,
      summary: "Wrong 2-step code",
    });
    throw new DomainError("CODE_INVALID");
  }
  return rotateSession(token, s.user, ipHash, "auth.login", "Signed in (2-step verified)");
}

async function rotateSession(
  oldToken: string,
  user: StaffUser,
  ipHash: string,
  action: string,
  summary: string,
): Promise<string> {
  const old = await db.session.findUniqueOrThrow({ where: { id: sha256Hex(oldToken) } });
  const fresh = randomToken(32);
  await db.$transaction([
    db.session.update({ where: { id: old.id }, data: { revokedAt: new Date() } }),
    db.session.create({
      data: {
        id: sha256Hex(fresh),
        userId: user.id,
        mfaVerified: true,
        expiresAt: old.expiresAt,
        ipHash,
        userAgent: old.userAgent,
      },
    }),
    db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
  ]);
  await audit(db, { type: "USER", user, ipHash }, action, { entityType: "User", entityId: user.id, summary });
  return fresh;
}

/** Start TOTP enrolment: returns the secret (kept client-side until confirmed) and a QR data URL. */
export async function beginEnrolment(user: StaffUser): Promise<{ secret: string; qr: string; uri: string }> {
  const secret = new Secret({ size: 20 }).base32;
  const uri = totpFor(secret, user.email).toString();
  return { secret, qr: await QRCode.toDataURL(uri, { margin: 1, width: 220 }), uri };
}

/** Confirm enrolment with a code; stores the encrypted secret and returns recovery codes (shown once). */
export async function confirmEnrolment(
  actor: Actor,
  token: string,
  secret: string,
  code: string,
): Promise<{ recoveryCodes: string[]; newToken: string }> {
  if (actor.type !== "USER") throw new DomainError("UNAUTHENTICATED");
  if (!/^[A-Z2-7]{16,64}$/.test(secret)) throw new DomainError("VALIDATION");
  if (totpFor(secret, actor.user.email).validate({ token: code.replace(/\s/g, ""), window: 1 }) === null)
    throw new DomainError("CODE_INVALID");
  const recoveryCodes = Array.from({ length: 10 }, () =>
    randomToken(8)
      .replace(/[^a-z0-9]/gi, "")
      .slice(0, 10)
      .toLowerCase()
      .padEnd(10, "x"),
  );
  const hashes = await Promise.all(recoveryCodes.map((c) => bcrypt.hash(c, 10)));
  await db.user.update({
    where: { id: actor.user.id },
    data: {
      totpSecretEnc: encrypt(secret, `User:${actor.user.id}:totp`).data,
      totpEnabledAt: new Date(),
      recoveryCodeHashes: hashes,
    },
  });
  const newToken = await rotateSession(
    token,
    actor.user,
    actor.ipHash ?? "",
    "auth.2fa.enrol",
    "Set up 2-step verification",
  );
  return { recoveryCodes, newToken };
}

export async function signOut(token: string | undefined) {
  if (!token) return;
  await db.session.updateMany({ where: { id: sha256Hex(token) }, data: { revokedAt: new Date() } });
}

export async function changePassword(actor: Actor, current: string, next: string) {
  if (actor.type !== "USER") throw new DomainError("UNAUTHENTICATED");
  const u = await db.user.findUniqueOrThrow({ where: { id: actor.user.id } });
  if (!u.passwordHash || !(await bcrypt.compare(current, u.passwordHash)))
    throw new DomainError("VALIDATION", "Your current password is not right.");
  const problem = passwordProblem(next);
  if (problem) throw new DomainError("VALIDATION", problem);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(next) } });
    await audit(tx, actor, "auth.password.change", {
      entityType: "User",
      entityId: u.id,
      summary: "Changed password",
    });
  });
}

/** Invite / reset tokens: set a password from an emailed link. Revokes all sessions. */
export async function setPasswordWithToken(rawToken: string, password: string) {
  const problem = passwordProblem(password);
  if (problem) throw new DomainError("VALIDATION", problem);
  const t = await db.authToken.findUnique({
    where: { tokenHash: sha256Hex(rawToken) },
    include: { user: true },
  });
  if (!t || t.usedAt || t.expiresAt < new Date() || !t.user.active)
    throw new DomainError("CODE_INVALID", "This link has expired. Please ask for a new one.");
  await db.$transaction(async (tx) => {
    await tx.authToken.update({ where: { id: t.id }, data: { usedAt: new Date() } });
    await tx.user.update({
      where: { id: t.userId },
      data: { passwordHash: await hashPassword(password), failedLoginCount: 0, lockedUntil: null },
    });
    await tx.session.updateMany({
      where: { userId: t.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await audit(
      tx,
      { type: "USER", user: toStaff(t.user) },
      t.type === "INVITE" ? "auth.invite.accepted" : "auth.password.reset",
      {
        entityType: "User",
        entityId: t.userId,
        summary: t.type === "INVITE" ? "Accepted invitation" : "Reset password",
      },
    );
  });
}

export async function tokenIsValid(rawToken: string): Promise<boolean> {
  const t = await db.authToken.findUnique({ where: { tokenHash: sha256Hex(rawToken) } });
  return !!t && !t.usedAt && t.expiresAt > new Date();
}
