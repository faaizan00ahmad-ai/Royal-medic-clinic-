import "server-only";
/**
 * Availability loader (architecture.md §5.2): loads all inputs with indexed queries,
 * then calls the pure engine. Always live (never cached).
 */
import { db, type Tx } from "@/server/infra/db";
import { getSetting } from "@/server/infra/settings";
import { addDays, dateStrToDb, dbDateToStr, localToUtc, todayLocal } from "@/lib/time";
import { computeAvailability, firstSlot, type AvailabilityResult, type EngineInput } from "./engine";

export { computeAvailability, firstSlot, isSlotFree } from "./engine";
export type { AvailabilityResult, Slot } from "./engine";

export interface AvailabilityQuery {
  serviceId: string;
  /** A doctor id, or "any". */
  doctorId?: string;
  fromDate?: string;
  days?: number;
  now?: Date;
  ignoreMinNotice?: boolean;
  /** Reschedule: don't count this appointment as busy. */
  excludeAppointmentId?: string;
  /** Staff bookings may use services/doctors not bookable online. */
  staff?: boolean;
}

export async function buildEngineInput(
  q: AvailabilityQuery,
  client: Tx | typeof db = db,
): Promise<EngineInput | null> {
  const now = q.now ?? new Date();
  const service = await client.service.findUnique({
    where: { id: q.serviceId },
    include: { doctors: { include: { doctor: true } } },
  });
  if (!service || !service.active || (!q.staff && !service.bookableOnline)) return null;
  const location = await client.location.findFirst({ where: { active: true }, orderBy: { sort: "asc" } });
  const tz = location?.timezone ?? "Europe/Dublin";
  const booking = await getSetting("booking", client);

  let doctors = service.doctors.map((d) => d.doctor).filter((d) => q.staff || d.bookableOnline);
  doctors.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  if (q.doctorId && q.doctorId !== "any") doctors = doctors.filter((d) => d.id === q.doctorId);
  const doctorIds = doctors.map((d) => d.id);

  const fromDate = q.fromDate ?? todayLocal(now, tz);
  const days = Math.min(Math.max(q.days ?? 10, 1), 62);
  const lastDate = addDays(fromDate, days);
  const rangeStart = localToUtc(fromDate, 0, tz) ?? new Date(`${fromDate}T00:00:00Z`);
  const rangeEnd = localToUtc(lastDate, 0, tz) ?? new Date(`${lastDate}T00:00:00Z`);

  if (!doctorIds.length)
    return {
      tz,
      now,
      fromDate,
      days,
      durationMin: service.durationMin,
      bufferAfterMin: service.bufferAfterMin,
      slotIntervalMin: booking.slotIntervalMin,
      minNoticeMin: booking.minNoticeMin,
      maxDaysAhead: booking.maxDaysAhead,
      doctorIds: [],
      weekly: [],
      extras: [],
      timeOff: [],
      busy: [],
    };

  const [weekly, extras, timeOff, busy] = await Promise.all([
    client.weeklyHours.findMany({
      where: { doctorId: { in: doctorIds }, ...(location ? { locationId: location.id } : {}) },
    }),
    client.extraSession.findMany({
      where: {
        doctorId: { in: doctorIds },
        date: { gte: dateStrToDb(fromDate), lte: dateStrToDb(lastDate) },
      },
    }),
    client.timeOff.findMany({
      where: {
        startDate: { lte: dateStrToDb(lastDate) },
        endDate: { gte: dateStrToDb(fromDate) },
        OR: [{ doctorId: null }, { doctorId: { in: doctorIds } }],
        AND: [{ OR: [{ locationId: null }, ...(location ? [{ locationId: location.id }] : [])] }],
      },
    }),
    client.appointment.findMany({
      where: {
        doctorId: { in: doctorIds },
        startsAt: { lt: rangeEnd },
        blockedUntil: { gt: rangeStart },
        ...(q.excludeAppointmentId ? { id: { not: q.excludeAppointmentId } } : {}),
        OR: [
          { status: { in: ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"] } },
          { status: "HELD", holdExpiresAt: { gt: now } },
        ],
      },
      select: { doctorId: true, startsAt: true, blockedUntil: true },
    }),
  ]);

  return {
    tz,
    now,
    fromDate,
    days,
    durationMin: service.durationMin,
    bufferAfterMin: service.bufferAfterMin,
    slotIntervalMin: booking.slotIntervalMin,
    minNoticeMin: booking.minNoticeMin,
    maxDaysAhead: q.staff ? Math.max(booking.maxDaysAhead, 365) : booking.maxDaysAhead,
    ignoreMinNotice: q.ignoreMinNotice ?? false,
    doctorIds,
    weekly: weekly.map((w) => ({
      doctorId: w.doctorId!,
      weekday: w.weekday,
      startMin: w.startMin,
      endMin: w.endMin,
    })),
    extras: extras.map((e) => ({
      doctorId: e.doctorId,
      date: dbDateToStr(e.date),
      startMin: e.startMin,
      endMin: e.endMin,
    })),
    timeOff: timeOff.map((t) => ({
      doctorId: t.doctorId,
      startDate: dbDateToStr(t.startDate),
      endDate: dbDateToStr(t.endDate),
      startMin: t.startMin,
      endMin: t.endMin,
    })),
    busy: busy.map((b) => ({ doctorId: b.doctorId, start: b.startsAt, end: b.blockedUntil })),
  };
}

export async function getAvailability(q: AvailabilityQuery): Promise<AvailabilityResult | null> {
  const input = await buildEngineInput(q);
  return input ? computeAvailability(input) : null;
}

/** Next free slot within 21 days (home "Next available" island). */
export async function getNextAvailable(serviceId: string, now = new Date()) {
  const res = await getAvailability({ serviceId, days: 21, now });
  if (!res) return null;
  const f = firstSlot(res);
  return f
    ? { date: f.date, t: f.slot.t, start: f.slot.start, days: res.days.slice(0, 7) }
    : { date: null, t: null, start: null, days: res.days.slice(0, 7) };
}

export async function serviceBySlug(slug: string) {
  return db.service.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      durationMin: true,
      priceCents: true,
      bookableOnline: true,
      active: true,
    },
  });
}
