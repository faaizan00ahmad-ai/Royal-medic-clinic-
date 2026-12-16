import "server-only";
/** Staff-side appointment operations: diary, status changes, walk-in/phone bookings. */
import { z } from "zod";
import { db, Prisma } from "@/server/infra/db";
import { StaffPatientSchema } from "@/lib/schemas/patient";
import { dateStrToDb, localParts, localToUtc, addDays } from "@/lib/time";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan, doctorScope } from "../staff/permissions";
import { buildEngineInput } from "../availability";
import { isSlotFree } from "../availability/engine";
import { enqueueConfirmation, enqueueAppointmentEmail } from "../notifications";
import { assertNoOverlap, newReference, slotKey, withDoctorLock } from "./holds";
import { cancelAppointmentTx, rescheduleTx } from "./manage";
import { normEmail } from "../patients";

export const DIARY_STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "NO_SHOW",
  "CANCELLED",
] as const;

export async function listAppointments(
  actor: Actor,
  q: { from: string; to: string; status?: string; search?: string },
) {
  const user = assertCan(actor, "appointments.view");
  const start = localToUtc(q.from, 0) ?? new Date(`${q.from}T00:00:00Z`);
  const end = localToUtc(addDays(q.to, 1), 0) ?? new Date(`${q.to}T23:59:59Z`);
  const search = q.search?.trim();
  return db.appointment.findMany({
    where: {
      ...doctorScope(user),
      startsAt: { gte: start, lt: end },
      status:
        q.status && (DIARY_STATUSES as readonly string[]).includes(q.status)
          ? (q.status as (typeof DIARY_STATUSES)[number])
          : { in: [...DIARY_STATUSES] },
      ...(search
        ? {
            OR: [
              { reference: { contains: search.toUpperCase() } },
              { patient: { lastName: { contains: search, mode: "insensitive" } } },
              { patient: { firstName: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: { startsAt: "asc" },
    include: {
      patient: { select: { id: true, firstName: true, lastName: true, preferredName: true } },
      doctor: { select: { name: true } },
      responses: { select: { id: true } },
    },
    take: 500,
  });
}

export async function getAppointmentForStaff(actor: Actor, id: string) {
  const user = assertCan(actor, "appointments.view");
  const a = await db.appointment.findFirst({
    where: { id, ...doctorScope(user) },
    include: {
      patient: true,
      doctor: true,
      service: true,
      location: true,
      payments: { include: { refunds: true }, orderBy: { createdAt: "asc" } },
      responses: { select: { id: true, flagSeverity: true } },
      uploads: { where: { deletedAt: null }, select: { id: true } },
      receipts: { orderBy: { issuedAt: "asc" } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, kind: true, status: true, createdAt: true },
      },
    },
  });
  if (!a || a.status === "HELD" || a.status === "EXPIRED") throw new DomainError("NOT_FOUND");
  return a;
}

export async function setAppointmentStatus(
  actor: Actor,
  id: string,
  status: "CHECKED_IN" | "COMPLETED" | "NO_SHOW" | "CONFIRMED",
) {
  const user = assertCan(actor, "appointments.manage");
  await db.$transaction(async (tx) => {
    const a = await tx.appointment.findFirst({ where: { id, ...doctorScope(user) } });
    if (!a) throw new DomainError("NOT_FOUND");
    const allowed: Record<string, string[]> = {
      CHECKED_IN: ["CONFIRMED"],
      COMPLETED: ["CONFIRMED", "CHECKED_IN"],
      NO_SHOW: ["CONFIRMED"],
      CONFIRMED: ["CHECKED_IN", "NO_SHOW"], // undo
    };
    if (!allowed[status]?.includes(a.status))
      throw new DomainError("CONFLICT", "That change is not possible now.");
    // BUG-4.2: a no-show can only be recorded once the appointment time has started.
    if (status === "NO_SHOW" && a.startsAt > new Date())
      throw new DomainError("CONFLICT", "You can only mark a no-show after the appointment time.");
    const active = status === "CHECKED_IN" || status === "CONFIRMED";
    // Undoing a no-show re-activates the slot: lock the doctor and make sure nobody has taken it since.
    if (a.status === "NO_SHOW" && active) {
      await withDoctorLock(tx, a.doctorId);
      try {
        await assertNoOverlap(tx, a.doctorId, a.startsAt, a.blockedUntil, a.id);
      } catch {
        throw new DomainError(
          "SLOT_TAKEN",
          "That time has been booked by someone else since, so the no-show can't be undone.",
        );
      }
    }
    await tx.appointment.update({
      where: { id },
      data: {
        status,
        activeSlotKey: active ? slotKey(a.doctorId, a.startsAt) : null,
        ...(status === "CHECKED_IN" ? { checkedInAt: new Date(), checkInMethod: "RECEPTION" as const } : {}),
        ...(status === "COMPLETED" ? { completedAt: new Date() } : {}),
      },
    });
    if (status === "COMPLETED" && a.patientId)
      await tx.patient.update({ where: { id: a.patientId }, data: { lastClinicalContactAt: new Date() } });
    await audit(tx, actor, `appointment.${status.toLowerCase()}`, {
      entityType: "Appointment",
      entityId: id,
      summary: `${a.reference} marked ${status.toLowerCase().replace("_", " ")}`,
    });
  });
}

export const StaffCancelSchema = z.object({
  reason: z.string().trim().min(2, "Please give a reason").max(300),
  notify: z.boolean(),
  refund: z.union([z.literal("full"), z.literal("none"), z.number().int().positive()]),
});

export async function staffCancel(actor: Actor, id: string, input: z.infer<typeof StaffCancelSchema>) {
  const user = assertCan(actor, "appointments.manage");
  if (input.refund !== "none") assertCan(actor, "payments.refund");
  const a = await db.appointment.findFirst({ where: { id, ...doctorScope(user) } });
  if (!a) throw new DomainError("NOT_FOUND");
  await db.$transaction((tx) =>
    cancelAppointmentTx(tx, actor, id, {
      by: "STAFF",
      reason: input.reason,
      refundCents: input.refund === "none" ? 0 : input.refund,
      notify: input.notify,
    }),
  );
}

export async function staffReschedule(actor: Actor, id: string, start: Date, notify: boolean) {
  const user = assertCan(actor, "appointments.manage");
  const a = await db.appointment.findFirst({ where: { id, ...doctorScope(user) } });
  if (!a) throw new DomainError("NOT_FOUND");
  await db.$transaction(
    (tx) => rescheduleTx(tx, actor, id, start, { staff: true, notify, ignoreMinNotice: true }),
    { timeout: 15_000 },
  );
}

/** Revoke previously emailed manage links and (optionally) email a fresh one. */
export async function revokeLinks(actor: Actor, id: string, resend: boolean) {
  const user = assertCan(actor, "appointments.manage");
  await db.$transaction(async (tx) => {
    const a = await tx.appointment.findFirst({ where: { id, ...doctorScope(user) } });
    if (!a) throw new DomainError("NOT_FOUND");
    await tx.appointment.update({ where: { id }, data: { manageTokenVersion: { increment: 1 } } });
    if (resend && a.status === "CONFIRMED") await enqueueAppointmentEmail(tx, "BOOKING_CONFIRMATION", a);
    await audit(tx, actor, "appointment.links_revoked", {
      entityType: "Appointment",
      entityId: id,
      summary: `Manage links revoked for ${a.reference}${resend ? " and a new one sent" : ""}`,
    });
  });
}

export async function setStaffNote(actor: Actor, id: string, note: string) {
  const user = assertCan(actor, "appointments.manage");
  await db.$transaction(async (tx) => {
    const a = await tx.appointment.findFirst({ where: { id, ...doctorScope(user) } });
    if (!a) throw new DomainError("NOT_FOUND");
    await tx.appointment.update({ where: { id }, data: { staffNote: note.slice(0, 500) || null } });
    await audit(tx, actor, "appointment.note", {
      entityType: "Appointment",
      entityId: id,
      summary: `Admin note updated on ${a.reference}`,
    });
  });
}

// ───────────────────────── Walk-in / phone booking ─────────────────────────

export const StaffBookingSchema = z.object({
  source: z.enum(["WALKIN", "PHONE"]),
  serviceId: z.string().min(10),
  doctorId: z.string().min(10),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  existingPatientId: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  patient: StaffPatientSchema.optional(),
  sendConfirmation: z.boolean().default(false),
  note: z.string().max(500).optional(),
});

export async function staffCreateBooking(actor: Actor, input: z.infer<typeof StaffBookingSchema>) {
  const user = assertCan(actor, "appointments.manage");
  if (user.role === "DOCTOR" && user.doctorId !== input.doctorId) throw new DomainError("FORBIDDEN");
  const [h, m] = input.time.split(":").map(Number) as [number, number];
  const start = localToUtc(input.date, h * 60 + m);
  if (!start) throw new DomainError("SLOT_INVALID");
  const service = await db.service.findUnique({ where: { id: input.serviceId } });
  if (!service || !service.active) throw new DomainError("NOT_FOUND");
  const engine = await buildEngineInput({
    serviceId: service.id,
    doctorId: input.doctorId,
    staff: true,
    ignoreMinNotice: true,
    fromDate: input.date,
    days: 1,
  });
  if (
    !engine ||
    !isSlotFree({ ...engine, busy: [] }, input.doctorId, start, localParts(start, engine.tz).date)
  )
    throw new DomainError("SLOT_INVALID", "That time is outside the doctor's hours or on a closed day.");
  const location = await db.location.findFirstOrThrow({ where: { active: true }, orderBy: { sort: "asc" } });

  return db.$transaction(
    async (tx) => {
      let patientId = input.existingPatientId;
      if (!patientId) {
        if (!input.patient) throw new DomainError("VALIDATION", "Choose a patient or enter their details.");
        const p = input.patient;
        const created = await tx.patient.create({
          data: {
            firstName: p.firstName,
            lastName: p.lastName,
            dateOfBirth: dateStrToDb(p.dateOfBirth),
            sexAtBirth: p.sexAtBirth,
            mobile: p.mobile,
            email: p.email ?? "",
            emailNormalized: p.email ? normEmail(p.email) : "",
            addressLine1: "To complete at reception",
            town: "",
            eircode: "",
          },
        });
        patientId = created.id;
      } else if (!(await tx.patient.findUnique({ where: { id: patientId } })))
        throw new DomainError("NOT_FOUND");

      await withDoctorLock(tx, input.doctorId);
      const endsAt = new Date(start.getTime() + service.durationMin * 60_000);
      const blockedUntil = new Date(endsAt.getTime() + service.bufferAfterMin * 60_000);
      await assertNoOverlap(tx, input.doctorId, start, blockedUntil);
      let a;
      try {
        a = await tx.appointment.create({
          data: {
            reference: newReference(),
            locationId: location.id,
            serviceId: service.id,
            doctorId: input.doctorId,
            patientId,
            startsAt: start,
            endsAt,
            blockedUntil,
            status: "CONFIRMED",
            source: input.source,
            channel: service.channels.includes("IN_PERSON") ? "IN_PERSON" : "PHONE",
            paymentChoice: "CLINIC",
            paymentStatus: (service.priceCents ?? 0) > 0 ? "UNPAID" : "NOT_REQUIRED",
            serviceName: service.name,
            durationMin: service.durationMin,
            priceCents: service.priceCents ?? 0,
            activeSlotKey: slotKey(input.doctorId, start),
            confirmedAt: new Date(),
            staffNote: input.note ?? null,
            createdByUserId: user.id,
          },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
          throw new DomainError("SLOT_TAKEN");
        throw e;
      }
      const patient = await tx.patient.findUniqueOrThrow({ where: { id: patientId } });
      if (input.sendConfirmation && patient.email) await enqueueConfirmation(tx, a, { notifyClinic: false });
      await audit(tx, actor, "booking.staff_created", {
        entityType: "Appointment",
        entityId: a.id,
        summary: `${input.source === "WALKIN" ? "Walk-in" : "Phone"} booking ${a.reference}`,
      });
      return a;
    },
    { timeout: 15_000 },
  );
}

export async function searchPatients(actor: Actor, q: string) {
  const user = assertCan(actor, "patients.view");
  const s = q.trim();
  if (s.length < 2) return [];
  // Dates as typed in Ireland (15/07/1959, 15-7-1959) or ISO (1959-07-15).
  const irish = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  const iso = irish ? `${irish[3]}-${irish[2]!.padStart(2, "0")}-${irish[1]!.padStart(2, "0")}` : s;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) ? dateStrToDb(iso) : null;
  return db.patient.findMany({
    where: {
      anonymisedAt: null,
      ...(user.role === "DOCTOR"
        ? { appointments: { some: { doctorId: user.doctorId ?? "__none__" } } }
        : {}),
      OR: [
        { lastName: { contains: s, mode: "insensitive" } },
        { firstName: { contains: s, mode: "insensitive" } },
        { emailNormalized: { contains: s.toLowerCase() } },
        { mobile: { contains: s.replace(/\s/g, "").replace(/^0/, "") } },
        ...(date ? [{ dateOfBirth: date }] : []),
      ],
    },
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true, mobile: true, email: true },
    take: 20,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
}

/** Max updatedAt of appointments in the diary window, for the admin poller. */
export async function diaryVersion(actor: Actor) {
  const user = assertCan(actor, "appointments.view");
  const now = Date.now();
  const where = {
    ...doctorScope(user),
    startsAt: { gte: new Date(now - 86_400_000), lt: new Date(now + 15 * 86_400_000) },
    status: { in: [...DIARY_STATUSES] },
  };
  const [agg, latest] = await Promise.all([
    db.appointment.aggregate({ where, _max: { updatedAt: true }, _count: true }),
    db.appointment.findFirst({
      where: { ...where, source: "ONLINE" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, startsAt: true, serviceName: true },
    }),
  ]);
  return { v: `${agg._max.updatedAt?.toISOString() ?? "0"}:${agg._count}`, latest };
}

/**
 * "Doctor ill" bulk action (BUG-4.4): cancel every confirmed / awaiting-payment booking inside a
 * closure, refund online payments in full and email each patient. One transaction and one audit
 * row per appointment, so a failure on one booking doesn't block the others.
 */
export async function cancelBookingsInClosure(
  actor: Actor,
  closureId: string,
  reason: string,
): Promise<{ cancelled: number; failed: string[] }> {
  assertCan(actor, "appointments.manage");
  const user = assertCan(actor, "hours.manage");
  const { closureClashes } = await import("../admin-catalogue");
  // V-7: a doctor may bulk-cancel only inside their own time off, and only their own patients.
  let scope: string | null | undefined;
  if (user.role === "DOCTOR") {
    const t = await db.timeOff.findUnique({ where: { id: closureId }, select: { doctorId: true } });
    if (!t || !user.doctorId || t.doctorId !== user.doctorId) throw new DomainError("FORBIDDEN");
    scope = user.doctorId;
  }
  const list = (await closureClashes(closureId, scope)).filter(
    (a) => a.status === "CONFIRMED" || a.status === "PENDING_PAYMENT",
  );
  let cancelled = 0;
  const failed: string[] = [];
  for (const a of list) {
    try {
      await db.$transaction((tx) =>
        cancelAppointmentTx(tx, actor, a.id, {
          by: "STAFF",
          reason: reason || "The clinic had to cancel (doctor unavailable)",
          refundCents: "full",
          notify: true,
        }),
      );
      cancelled++;
    } catch {
      failed.push(a.reference);
    }
  }
  return { cancelled, failed };
}
