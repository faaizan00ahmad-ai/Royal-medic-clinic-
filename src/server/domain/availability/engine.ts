import "server-only";
/**
 * Availability engine (architecture.md §5.3): a PURE function, no I/O.
 * Wall-clock windows (local minutes) per doctor and date, minus closures, sliced on
 * a grid from local midnight, then filtered by min notice, horizon and busy intervals.
 * DST: local times inside the spring-forward gap are skipped; each local minute is
 * generated once on the fall-back day.
 */
import { addDays, diffDays, localToUtc, minutesToHHMM, todayLocal, weekdayOf } from "@/lib/time";

export type Range = [number, number]; // [startMin, endMin) local minutes

export interface WeeklyRow {
  doctorId: string;
  weekday: number;
  startMin: number;
  endMin: number;
}
export interface ExtraRow {
  doctorId: string;
  date: string;
  startMin: number;
  endMin: number;
}
export interface TimeOffRow {
  doctorId: string | null; // null = whole clinic
  startDate: string;
  endDate: string; // inclusive
  startMin: number | null; // null = whole day
  endMin: number | null;
}
export interface BusyRow {
  doctorId: string;
  start: Date;
  end: Date; // blockedUntil (end + buffer)
}

export interface EngineInput {
  tz: string;
  now: Date;
  fromDate: string;
  days: number;
  durationMin: number;
  bufferAfterMin: number;
  slotIntervalMin: number;
  minNoticeMin: number;
  maxDaysAhead: number;
  doctorIds: string[];
  weekly: WeeklyRow[];
  extras: ExtraRow[];
  timeOff: TimeOffRow[];
  busy: BusyRow[];
  /** Staff walk-in bookings may ignore minimum notice. */
  ignoreMinNotice?: boolean;
}

export interface Slot {
  t: string; // "18:15" local
  start: string; // ISO UTC
  doctors: string[]; // free doctors at this instant, in input order
}
export interface AvailabilityResult {
  /** open = the clinic/doctor has hours that day (0 free + open = "full", D-25). */
  days: { date: string; count: number; open: boolean }[];
  slots: Record<string, Slot[]>;
}

/** Merge overlapping/adjacent ranges. */
export function mergeRanges(ranges: Range[]): Range[] {
  const sorted = ranges.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** Subtract `cut` from every range. */
export function subtractRange(ranges: Range[], cut: Range): Range[] {
  const out: Range[] = [];
  for (const [a, b] of ranges) {
    if (cut[1] <= a || cut[0] >= b) {
      out.push([a, b]);
      continue;
    }
    if (cut[0] > a) out.push([a, cut[0]]);
    if (cut[1] < b) out.push([cut[1], b]);
  }
  return out;
}

/** Bookable windows for one doctor on one local date. */
export function windowsFor(
  doctorId: string,
  date: string,
  weekly: WeeklyRow[],
  extras: ExtraRow[],
  timeOff: TimeOffRow[],
): Range[] {
  const wd = weekdayOf(date);
  let win: Range[] = [
    ...weekly
      .filter((w) => w.doctorId === doctorId && w.weekday === wd)
      .map((w): Range => [w.startMin, w.endMin]),
    ...extras
      .filter((e) => e.doctorId === doctorId && e.date === date)
      .map((e): Range => [e.startMin, e.endMin]),
  ];
  win = mergeRanges(win);
  for (const t of timeOff) {
    if (t.doctorId !== null && t.doctorId !== doctorId) continue;
    if (date < t.startDate || date > t.endDate) continue;
    if (t.startMin === null || t.endMin === null) return [];
    win = subtractRange(win, [t.startMin, t.endMin]);
  }
  return mergeRanges(win);
}

export function computeAvailability(input: EngineInput): AvailabilityResult {
  const { tz, now, durationMin, bufferAfterMin, slotIntervalMin } = input;
  const today = todayLocal(now, tz);
  const lastDate = addDays(today, input.maxDaysAhead);
  const earliest = input.ignoreMinNotice ? now.getTime() : now.getTime() + input.minNoticeMin * 60_000;
  const busyBy = new Map<string, BusyRow[]>();
  for (const b of input.busy) {
    const list = busyBy.get(b.doctorId) ?? [];
    list.push(b);
    busyBy.set(b.doctorId, list);
  }

  const days: AvailabilityResult["days"] = [];
  const slots: AvailabilityResult["slots"] = {};

  for (let i = 0; i < input.days; i++) {
    const date = addDays(input.fromDate, i);
    if (date < today || date > lastDate) {
      days.push({ date, count: 0, open: false });
      slots[date] = [];
      continue;
    }
    const byStart = new Map<number, Slot>();
    let open = false;
    for (const doctorId of input.doctorIds) {
      const busy = busyBy.get(doctorId) ?? [];
      for (const [ws, we] of windowsFor(doctorId, date, input.weekly, input.extras, input.timeOff)) {
        if (we - ws >= durationMin) open = true;
        const first = Math.ceil(ws / slotIntervalMin) * slotIntervalMin;
        for (let m = first; m + durationMin <= we; m += slotIntervalMin) {
          const start = localToUtc(date, m, tz);
          if (!start) continue; // DST gap
          const s = start.getTime();
          if (s < earliest) continue;
          const blockEnd = s + (durationMin + bufferAfterMin) * 60_000;
          if (busy.some((b) => s < b.end.getTime() && blockEnd > b.start.getTime())) continue;
          const existing = byStart.get(s);
          if (existing) {
            if (!existing.doctors.includes(doctorId)) existing.doctors.push(doctorId);
          } else byStart.set(s, { t: minutesToHHMM(m), start: start.toISOString(), doctors: [doctorId] });
        }
      }
    }
    const list = [...byStart.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    slots[date] = list;
    days.push({ date, count: list.length, open });
  }
  return { days, slots };
}

/** Is `start` a valid free slot for `doctorId`? Used to re-check inside the hold transaction. */
export function isSlotFree(
  input: Omit<EngineInput, "fromDate" | "days">,
  doctorId: string,
  start: Date,
  date: string,
): boolean {
  const res = computeAvailability({ ...input, doctorIds: [doctorId], fromDate: date, days: 1 });
  return (res.slots[date] ?? []).some((s) => s.start === start.toISOString());
}

/** First free slot across a range (home "Next available" card). */
export function firstSlot(res: AvailabilityResult): { date: string; slot: Slot } | null {
  for (const d of res.days) {
    const s = res.slots[d.date]?.[0];
    if (s) return { date: d.date, slot: s };
  }
  return null;
}

/** "Today" / "Tomorrow" / weekday label relative to the clinic's today. */
export function relativeDayLabel(date: string, today: string): string | null {
  const n = diffDays(today, date);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  return null;
}
