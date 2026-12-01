import "server-only";
import { z } from "zod";
import { db, type Tx } from "@/server/infra/db";
import { randomToken, sha256Hex } from "@/server/infra/crypto";
import { DomainError } from "../errors";
import { audit, type Actor, type Role } from "../audit";
import { assertCan } from "./permissions";
import { appUrl, sendDirect } from "../notifications";
import { env } from "@/server/infra/env";
import { devEmailShortcutsEnabled } from "@/server/infra/email";

/** Dev only (console email provider, never production): the link is also returned for the UI. */
const devLink = (link: string) => (devEmailShortcutsEnabled(env()) ? link : undefined);

export const InviteSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(200),
  role: z.enum(["OWNER", "ADMIN", "RECEPTION", "DOCTOR"]),
  doctorId: z
    .string()
    .optional()
    .transform((v) => v || undefined),
});

export async function listStaff(actor: Actor) {
  assertCan(actor, "staff.manage");
  return db.user.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      username: true,
      role: true,
      active: true,
      totpEnabledAt: true,
      lastLoginAt: true,
      doctorId: true,
      passwordHash: true,
    },
  });
}

async function issueToken(tx: Tx, userId: string, type: "INVITE" | "PASSWORD_RESET", hours: number) {
  const raw = randomToken(32);
  await tx.authToken.create({
    data: { type, userId, tokenHash: sha256Hex(raw), expiresAt: new Date(Date.now() + hours * 3_600_000) },
  });
  return raw;
}

function guardOwnerRows(actor: Actor, targetRole: Role) {
  if (actor.type === "USER" && actor.user.role === "ADMIN" && targetRole === "OWNER")
    throw new DomainError("FORBIDDEN", "Only an owner can change owner accounts.");
}

export async function inviteStaff(
  actor: Actor,
  input: z.infer<typeof InviteSchema>,
): Promise<{ devLink?: string }> {
  assertCan(actor, "staff.manage");
  guardOwnerRows(actor, input.role);
  const raw = await db.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { email: input.email } }))
      throw new DomainError("CONFLICT", "A staff member with that email already exists.");
    // BUG-4.1: a doctor profile can belong to one staff account only.
    if (input.role === "DOCTOR") {
      if (!input.doctorId)
        throw new DomainError("VALIDATION", "Choose the doctor profile for this Doctor account.");
      const linked = await tx.user.findUnique({
        where: { doctorId: input.doctorId },
        include: { doctor: true },
      });
      if (linked)
        throw new DomainError(
          "CONFLICT",
          `${linked.doctor?.name ?? "That doctor"} is already linked to the staff account ${linked.name}. Choose another doctor profile, or add a new doctor first.`,
        );
    }
    const u = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        role: input.role,
        doctorId: input.role === "DOCTOR" ? (input.doctorId ?? null) : null,
      },
    });
    await audit(tx, actor, "staff.invite", {
      entityType: "User",
      entityId: u.id,
      summary: `Invited ${input.name} as ${input.role.toLowerCase()}`,
    });
    return issueToken(tx, u.id, "INVITE", 72);
  });
  const link = appUrl(`/admin/invite/${raw}`);
  await sendDirect("STAFF_INVITE", input.email, { name: input.name, link });
  return { devLink: devLink(link) };
}

async function activeOwners(tx: Tx) {
  return tx.user.count({ where: { role: "OWNER", active: true } });
}

export async function changeRole(actor: Actor, userId: string, role: Role) {
  assertCan(actor, "staff.manage");
  await db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    guardOwnerRows(actor, u.role);
    guardOwnerRows(actor, role);
    if (u.role === "OWNER" && role !== "OWNER" && u.active && (await activeOwners(tx)) < 2)
      throw new DomainError("LAST_OWNER");
    await tx.user.update({ where: { id: userId }, data: { role } });
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, actor, "staff.role", {
      entityType: "User",
      entityId: userId,
      summary: `Role of ${u.name} changed from ${u.role.toLowerCase()} to ${role.toLowerCase()}`,
    });
  });
}

export async function setActive(actor: Actor, userId: string, active: boolean) {
  assertCan(actor, "staff.manage");
  await db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    guardOwnerRows(actor, u.role);
    if (!active && u.role === "OWNER" && u.active && (await activeOwners(tx)) < 2)
      throw new DomainError("LAST_OWNER");
    if (actor.type === "USER" && actor.user.id === userId && !active)
      throw new DomainError("CONFLICT", "You cannot deactivate yourself.");
    await tx.user.update({ where: { id: userId }, data: { active } });
    if (!active)
      await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, actor, active ? "staff.reactivate" : "staff.deactivate", {
      entityType: "User",
      entityId: userId,
      summary: `${active ? "Reactivated" : "Deactivated"} ${u.name}`,
    });
  });
}

export async function reset2fa(actor: Actor, userId: string) {
  assertCan(actor, "staff.manage");
  await db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    guardOwnerRows(actor, u.role);
    await tx.user.update({
      where: { id: userId },
      data: { totpSecretEnc: null, totpEnabledAt: null, recoveryCodeHashes: [] },
    });
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, actor, "staff.2fa.reset", {
      entityType: "User",
      entityId: userId,
      summary: `Reset 2-step verification for ${u.name}`,
    });
  });
}

export async function sendPasswordReset(actor: Actor, userId: string): Promise<{ devLink?: string }> {
  assertCan(actor, "staff.manage");
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  guardOwnerRows(actor, u.role);
  const raw = await db.$transaction(async (tx) => {
    await audit(tx, actor, "staff.password.reset_sent", {
      entityType: "User",
      entityId: userId,
      summary: `Password reset link sent to ${u.name}`,
    });
    return issueToken(tx, userId, u.passwordHash ? "PASSWORD_RESET" : "INVITE", u.passwordHash ? 1 : 72);
  });
  const link = appUrl(`/admin/${u.passwordHash ? "reset" : "invite"}/${raw}`);
  await sendDirect(u.passwordHash ? "PASSWORD_RESET" : "STAFF_INVITE", u.email, { name: u.name, link });
  return { devLink: devLink(link) };
}

export async function setUsername(actor: Actor, userId: string, username: string) {
  const owner = assertCan(actor, "staff.manage");
  if (owner.role !== "OWNER") throw new DomainError("FORBIDDEN", "Only an owner can set usernames.");
  const u = username.trim().toLowerCase();
  if (u && !/^[a-z0-9._-]{3,40}$/.test(u))
    throw new DomainError("VALIDATION", "Usernames use 3–40 letters, digits, dots, dashes or underscores.");
  await db.$transaction(async (tx) => {
    const clash = u ? await tx.user.findFirst({ where: { username: u, id: { not: userId } } }) : null;
    if (clash) throw new DomainError("CONFLICT", "That username is taken.");
    await tx.user.update({ where: { id: userId }, data: { username: u || null } });
    await audit(tx, actor, "staff.username", {
      entityType: "User",
      entityId: userId,
      summary: u ? "Username set" : "Username removed",
    });
  });
}
