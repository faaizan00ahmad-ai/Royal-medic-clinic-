import "server-only";
import { db, type Prisma, type Tx } from "@/server/infra/db";

/** Who is acting. Every domain function takes one and checks permissions itself. */
export type Role = "OWNER" | "ADMIN" | "RECEPTION" | "DOCTOR";
export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  doctorId: string | null;
}
export type Actor =
  | { type: "USER"; user: StaffUser; ipHash?: string }
  | { type: "PATIENT"; ipHash?: string }
  | { type: "SYSTEM" };

export const SYSTEM: Actor = { type: "SYSTEM" };

/**
 * Append-only audit log (DB trigger forbids UPDATE/DELETE). Written in the same
 * transaction as the change. Summary/meta must never contain health data or codes.
 */
export async function audit(
  tx: Tx | typeof db,
  actor: Actor,
  action: string,
  opts: { entityType?: string; entityId?: string; summary: string; meta?: Record<string, unknown> },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actorType: actor.type,
      userId: actor.type === "USER" ? actor.user.id : null,
      action,
      entityType: opts.entityType ?? null,
      entityId: opts.entityId ?? null,
      summary: opts.summary.slice(0, 500),
      meta: opts.meta ? (opts.meta as Prisma.InputJsonValue) : undefined,
      ipHash: actor.type !== "SYSTEM" ? (actor.ipHash ?? null) : null,
    },
  });
}

export interface AuditQuery {
  q?: string;
  action?: string;
  take?: number;
  before?: bigint;
}

export async function listAudit(q: AuditQuery) {
  const rows = await db.auditLog.findMany({
    where: {
      ...(q.action ? { action: { startsWith: q.action } } : {}),
      ...(q.q
        ? {
            OR: [
              { summary: { contains: q.q, mode: "insensitive" } },
              { action: { contains: q.q } },
              { entityId: q.q },
            ],
          }
        : {}),
      ...(q.before ? { id: { lt: q.before } } : {}),
    },
    orderBy: { id: "desc" },
    take: Math.min(q.take ?? 100, 500),
    include: { user: { select: { name: true, role: true } } },
  });
  return rows.map((r) => ({
    id: r.id.toString(),
    at: r.at,
    actorType: r.actorType,
    who:
      r.user?.name ??
      (r.actorType === "PATIENT" ? "Patient" : r.actorType === "SYSTEM" ? "System" : "Unknown"),
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    summary: r.summary,
  }));
}

/** Record a denied staff attempt (ADM-02 AC2). Never throws. */
export async function auditDenied(actor: Actor, permission: string): Promise<void> {
  try {
    await audit(db, actor, "auth.forbidden", {
      summary: `Access denied (${permission})${actor.type === "USER" ? ` for ${actor.user.role.toLowerCase()}` : ""}`,
    });
  } catch {
    /* the 403 must not depend on the audit write */
  }
}
