import "server-only";
/** Patient self-service via signed manage links (architecture.md §5.9). */
import { db, Prisma, type Tx } from "@/server/infra/db";
import { getSetting } from "@/server/infra/settings";
import { parseManageToken, verifyManageToken } from "@/server/infra/tokens";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { buildEngineInput } from "../availability";
import { isSlotFree } from "../availability/engine";
import {
  cancelReminders,
  enqueueAppointmentEmail,
  enqueueReminders,
  buildIcs,
  manageUrl,
} from "../notifications";
import { requestRefund } from "../payments";
import { assertNoOverlap, slotKey, withDoctorLock } from "./holds";
import { localParts } from "@/lib/time";

const ACTIVE = ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"] as const;

export async function appointmentByToken(token: string) {
  const parsed = parseManageToken(token);
  if (!parsed) return null;
  const a = await db.appointment.findUnique({
    where: { id: parsed.appointmentId },
    include: {
      service: true,
      doctor: true,
      location: true,
      patient: true,
      payments: true,
      responses: { select: { id: true } },
    },
  });
  if (!a || !verifyManageToken(token, a.id, a.manageTokenVersion)) return null;
  if (a.status === "HELD" || a.status === "EXPIRED") return null;
  return a;
}

/** Is the appointment still changeable online (outside the cancel window)? */
export function canChangeOnline(startsAt: Date, cancelWindowHours: number, now = new Date()): boolean {
  return now.getTime() < startsAt.getTime() - cancelWindowHours * 3_600_000;
}

/** Cancel + revert availability, refund online payments in policy, notify. Shared by patient and staff. */
export async function cancelAppointmentTx(
  tx: Tx,
  actor: Actor,
  appointmentId: string,
  opts: {
    by: "PATIENT" | "STAFF" | "SYSTEM";
    reason: string;
    /** 0 = no refund */ refundCents: number | "full";
    notify: boolean;
  },
) {
  const a = await tx.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    include: { payments: true },
  });
  if (!(ACTIVE as readonly string[]).includes(a.status))
    throw new DomainError("CONFLICT", "This appointment cannot be cancelled");
  await tx.appointment.update({
    where: { id: a.id },
    data: {
      status: "CANCELLED",
      activeSlotKey: null,
      cancelledAt: new Date(),
      cancelledBy: opts.by,
      cancelReason: opts.reason.slice(0, 300),
    },
  });
  const paid =
    a.payments.find((p) => p.status === "SUCCEEDED" && p.provider !== "CLINIC") ??
    a.payments.find((p) => p.status === "SUCCEEDED");
  if (paid && opts.refundCents !== 0) {
    const amount = opts.refundCents === "full" ? paid.amountCents - paid.refundedCents : opts.refundCents;
    if (amount > 0)
      await requestRefund(
        tx,
        paid.id,
        amount,
        opts.reason || "Cancelled",
        actor.type === "USER" ? actor.user.id : null,
      );
  }
  const pending = a.payments.find((p) => p.status === "PENDING");
  if (pending) await tx.payment.update({ where: { id: pending.id }, data: { status: "CANCELLED" } });
  await cancelReminders(tx, a.id);
  if (opts.notify) await enqueueAppointmentEmail(tx, "CANCELLED", a);
  await enqueueAppointmentEmail(tx, "CLINIC_NOTIFICATION", a, {
    event: `cancelled by ${opts.by.toLowerCase()}`,
  });
  await audit(tx, actor, "appointment.cancel", {
    entityType: "Appointment",
    entityId: a.id,
    summary: `Cancelled ${a.reference} (${opts.by.toLowerCase()})`,
  });
}

export async function cancelByPatient(token: string, reason: string, actor: Actor) {
  const a = await appointmentByToken(token);
  if (!a) throw new DomainError("NOT_FOUND");
  const booking = await getSetting("booking");
  if (!canChangeOnline(a.startsAt, booking.cancelWindowHours)) throw new DomainError("INSIDE_CANCEL_WINDOW");
  await db.$transaction((tx) =>
    cancelAppointmentTx(tx, actor, a.id, {
      by: "PATIENT",
      reason: reason || "Cancelled online by patient",
      refundCents: "full",
      notify: true,
    }),
  );
}

/** Move an appointment to a new start (same row). Validates hours/closures and overlaps under the doctor lock. */
export async function rescheduleTx(
  tx: Tx,
  actor: Actor,
  appointmentId: string,
  start: Date,
  opts: { staff: boolean; notify: boolean; ignoreMinNotice?: boolean },
) {
  const a = await tx.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
  if (!(ACTIVE as readonly string[]).includes(a.status) || a.status === "CHECKED_IN")
    throw new DomainError("CONFLICT", "This appointment cannot be moved");
  const engine = await buildEngineInput(
    {
      serviceId: a.serviceId,
      doctorId: a.doctorId,
      staff: opts.staff,
      ignoreMinNotice: opts.ignoreMinNotice,
      excludeAppointmentId: a.id,
      fromDate: localParts(start).date,
      days: 1,
    },
    tx,
  );
  if (!engine || !isSlotFree({ ...engine, busy: [] }, a.doctorId, start, localParts(start, engine.tz).date))
    throw new DomainError("SLOT_INVALID");
  await withDoctorLock(tx, a.doctorId);
  const endsAt = new Date(start.getTime() + a.durationMin * 60_000);
  const blockedUntil = new Date(endsAt.getTime() + (a.blockedUntil.getTime() - a.endsAt.getTime()));
  await assertNoOverlap(tx, a.doctorId, start, blockedUntil, a.id);
  try {
    await tx.appointment.update({
      where: { id: a.id },
      data: {
        startsAt: start,
        endsAt,
        blockedUntil,
        activeSlotKey: slotKey(a.doctorId, start),
        rescheduleCount: { increment: 1 },
        reminder24hSentAt: null,
        reminder2hSentAt: null,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new DomainError("SLOT_TAKEN");
    throw e;
  }
  await cancelReminders(tx, a.id);
  if (a.status === "CONFIRMED") await enqueueReminders(tx, { id: a.id, startsAt: start });
  if (opts.notify) await enqueueAppointmentEmail(tx, "RESCHEDULED", { id: a.id, startsAt: start });
  await enqueueAppointmentEmail(
    tx,
    "CLINIC_NOTIFICATION",
    { id: a.id, startsAt: start },
    { event: "rescheduled" },
  );
  await audit(tx, actor, "appointment.reschedule", {
    entityType: "Appointment",
    entityId: a.id,
    summary: `Moved ${a.reference}`,
  });
}

export async function rescheduleByPatient(token: string, start: Date, actor: Actor) {
  const a = await appointmentByToken(token);
  if (!a) throw new DomainError("NOT_FOUND");
  const booking = await getSetting("booking");
  if (!canChangeOnline(a.startsAt, booking.cancelWindowHours)) throw new DomainError("INSIDE_CANCEL_WINDOW");
  await db.$transaction((tx) => rescheduleTx(tx, actor, a.id, start, { staff: false, notify: true }), {
    timeout: 15_000,
  });
}

export async function icsForToken(token: string): Promise<string | null> {
  const a = await appointmentByToken(token);
  if (!a || a.status === "CANCELLED") return null;
  return buildIcs(a, manageUrl(a.id, a.manageTokenVersion));
}
