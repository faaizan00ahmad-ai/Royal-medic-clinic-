import "server-only";
/**
 * Slot holds and double-booking prevention (architecture.md §5.5):
 *  - pg_advisory_xact_lock per doctor serialises writers, so the overlap check can't race;
 *  - Appointment.activeSlotKey @unique is the DB-level backstop for identical starts.
 */
import { db, Prisma, type Tx } from "@/server/infra/db";
import { randomInt, randomToken, sha256Hex } from "@/server/infra/crypto";
import { getSetting } from "@/server/infra/settings";
import { localParts } from "@/lib/time";
import { DomainError, isLockContention } from "../errors";
import { buildEngineInput } from "../availability";
import { isSlotFree } from "../availability/engine";

export const ACTIVE_STATUSES = ["HELD", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"] as const;

export async function withDoctorLock(tx: Tx, doctorId: string): Promise<void> {
  // V-9: fail fast under a burst instead of queueing for minutes; callers map the error to SLOT_TAKEN.
  await tx.$executeRaw`SET LOCAL lock_timeout = '3s'`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`slot:${doctorId}`}))`;
}

export const slotKey = (doctorId: string, start: Date) => `${doctorId}|${start.toISOString()}`;

const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function newReference(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `RM-${s}`;
}

/** Throws SLOT_TAKEN if any active appointment of this doctor overlaps [start, blockedUntil). */
export async function assertNoOverlap(
  tx: Tx | typeof db,
  doctorId: string,
  start: Date,
  blockedUntil: Date,
  excludeId?: string,
  now = new Date(),
) {
  const clash = await tx.appointment.findFirst({
    where: {
      doctorId,
      startsAt: { lt: blockedUntil },
      blockedUntil: { gt: start },
      ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [
        { status: { in: ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"] } },
        { status: "HELD", holdExpiresAt: { gt: now } },
      ],
    },
    select: { id: true },
  });
  if (clash) throw new DomainError("SLOT_TAKEN");
}

/** Expire this doctor's stale holds (frees their activeSlotKey). Call inside the doctor lock. */
export async function expireDoctorHolds(tx: Tx, doctorId: string, now = new Date()) {
  await tx.appointment.updateMany({
    where: { doctorId, status: "HELD", holdExpiresAt: { lt: now } },
    data: { status: "EXPIRED", activeSlotKey: null, holdTokenHash: null },
  });
}

/** Pick the doctor for "any available": fewest active appointments that local day, then sort. */
async function pickDoctor(
  tx: Tx | typeof db,
  candidates: string[],
  start: Date,
  tz: string,
): Promise<string[]> {
  if (candidates.length <= 1) return candidates;
  const day = localParts(start, tz).date;
  const dayStart = new Date(start.getTime() - 24 * 3_600_000);
  const dayEnd = new Date(start.getTime() + 24 * 3_600_000);
  const rows = await tx.appointment.findMany({
    where: {
      doctorId: { in: candidates },
      status: { in: [...ACTIVE_STATUSES] },
      startsAt: { gte: dayStart, lt: dayEnd },
    },
    select: { doctorId: true, startsAt: true },
  });
  const counts = new Map(candidates.map((c) => [c, 0]));
  for (const r of rows)
    if (localParts(r.startsAt, tz).date === day) counts.set(r.doctorId, (counts.get(r.doctorId) ?? 0) + 1);
  return [...candidates].sort(
    (a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0) || candidates.indexOf(a) - candidates.indexOf(b),
  );
}

export interface HoldResult {
  appointmentId: string;
  token: string;
  expiresAt: Date;
  doctorId: string;
  startsAt: Date;
}

/**
 * Create a HELD appointment for a slot. Re-validates the slot against the engine
 * (hours, closures, notice) inside the lock. Any previous hold for the same browser
 * token is released first (one hold per browser).
 */
export async function createHold(input: {
  serviceId: string;
  /** A doctor id, or "any". */
  doctorId: string;
  start: Date;
  previousToken?: string;
  now?: Date;
}): Promise<HoldResult> {
  const now = input.now ?? new Date();
  const booking = await getSetting("booking");
  const engine = await buildEngineInput({
    serviceId: input.serviceId,
    doctorId: input.doctorId,
    now,
    days: 1,
    fromDate: localParts(input.start).date,
  });
  if (!engine || !engine.doctorIds.length) throw new DomainError("NOT_BOOKABLE");
  const date = localParts(input.start, engine.tz).date;
  const service = await db.service.findUniqueOrThrow({ where: { id: input.serviceId } });
  const location = await db.location.findFirstOrThrow({ where: { active: true }, orderBy: { sort: "asc" } });
  const token = randomToken(32);
  const endsAt = new Date(input.start.getTime() + service.durationMin * 60_000);
  const blockedUntil = new Date(endsAt.getTime() + service.bufferAfterMin * 60_000);
  const expiresAt = new Date(now.getTime() + booking.holdMinutes * 60_000);

  if (input.previousToken) await releaseHoldByToken(input.previousToken);

  const ordered =
    input.doctorId === "any" ? engine.doctorIds : engine.doctorIds.filter((d) => d === input.doctorId);
  const candidates = ordered.filter((d) => isSlotFree({ ...engine, busy: [] }, d, input.start, date));
  if (!candidates.length) throw new DomainError("SLOT_INVALID");
  const order = await pickDoctor(db, candidates, input.start, engine.tz);

  for (const doctorId of order) {
    try {
      // V-9: cheap read outside any transaction or lock, so a burst of losers on one slot never queues.
      await assertNoOverlap(db, doctorId, input.start, blockedUntil, undefined, now);
      const id = await db.$transaction(
        async (tx) => {
          await withDoctorLock(tx, doctorId);
          await expireDoctorHolds(tx, doctorId, now);
          await assertNoOverlap(tx, doctorId, input.start, blockedUntil, undefined, now);
          const a = await tx.appointment.create({
            data: {
              reference: newReference(),
              locationId: location.id,
              serviceId: service.id,
              doctorId,
              startsAt: input.start,
              endsAt,
              blockedUntil,
              status: "HELD",
              source: "ONLINE",
              channel: service.channels.includes("IN_PERSON") ? "IN_PERSON" : "PHONE",
              serviceName: service.name,
              durationMin: service.durationMin,
              priceCents: service.priceCents ?? 0,
              activeSlotKey: slotKey(doctorId, input.start),
              holdTokenHash: sha256Hex(token),
              holdExpiresAt: expiresAt,
            },
          });
          return a.id;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 3_000, timeout: 8_000 },
      );
      return { appointmentId: id, token, expiresAt, doctorId, startsAt: input.start };
    } catch (e) {
      const taken =
        (e instanceof DomainError && e.code === "SLOT_TAKEN") ||
        (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") ||
        isLockContention(e);
      if (!taken) throw e;
    }
  }
  throw new DomainError("SLOT_TAKEN");
}

export async function findHold(token: string | undefined, now = new Date()) {
  if (!token) return null;
  const a = await db.appointment.findFirst({
    where: { holdTokenHash: sha256Hex(token), status: "HELD", holdExpiresAt: { gt: now } },
    include: { service: true, doctor: true, location: true },
  });
  return a;
}

export async function releaseHoldByToken(token: string): Promise<void> {
  await db.appointment.updateMany({
    where: { holdTokenHash: sha256Hex(token), status: "HELD" },
    data: { status: "EXPIRED", activeSlotKey: null, holdTokenHash: null },
  });
}

/** Cron sweep: expire lapsed holds (availability already ignores them lazily). */
export async function expireStaleHolds(now = new Date()): Promise<number> {
  const r = await db.appointment.updateMany({
    where: { status: "HELD", holdExpiresAt: { lt: now } },
    data: { status: "EXPIRED", activeSlotKey: null, holdTokenHash: null },
  });
  return r.count;
}

/** WCAG 2.2.1: let the patient extend the hold once, up to 30 minutes in total. */
export async function extendHold(token: string, now = new Date()): Promise<Date | null> {
  const a = await findHold(token, now);
  if (!a || !a.holdExpiresAt) return null;
  const cap = a.createdAt.getTime() + 30 * 60_000;
  const next = new Date(Math.min(cap, now.getTime() + 15 * 60_000));
  if (next <= a.holdExpiresAt) return a.holdExpiresAt;
  await db.appointment.update({ where: { id: a.id }, data: { holdExpiresAt: next } });
  return next;
}
