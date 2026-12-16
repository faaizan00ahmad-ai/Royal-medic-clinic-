/**
 * Clinic time helpers. All instants are UTC `Date`s; clinic wall-clock times are
 * "YYYY-MM-DD" + minutes from local midnight in the clinic timezone (Europe/Dublin).
 * Isomorphic: no server-only imports.
 */
import { TZDate } from "@date-fns/tz";

export const CLINIC_TZ = "Europe/Dublin";
export const LOCALE = "en-IE";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parts(dateStr: string): [number, number, number] {
  return dateStr.split("-").map(Number) as [number, number, number];
}

export function isDateStr(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = parts(s);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Pure calendar arithmetic on "YYYY-MM-DD" (no timezone involved). */
export function addDays(dateStr: string, n: number): string {
  const [y, m, d] = parts(dateStr);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday for a calendar date. */
export function weekdayOf(dateStr: string): number {
  const [y, m, d] = parts(dateStr);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Whole days from a to b. */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** Calendar date string -> Date at UTC midnight (for Prisma @db.Date columns). */
export function dateStrToDb(dateStr: string): Date {
  const [y, m, d] = parts(dateStr);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Prisma @db.Date value -> "YYYY-MM-DD". */
export function dbDateToStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function dtf(tz: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = tz + JSON.stringify(opts);
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, { timeZone: tz, ...opts });
    fmtCache.set(key, f);
  }
  return f;
}

/** Local wall-clock parts of an instant in `tz`. */
export function localParts(
  instant: Date,
  tz = CLINIC_TZ,
): { date: string; minutes: number; weekday: number } {
  const p = dtf(tz, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return { date, minutes, weekday: weekdayOf(date) };
}

/** Today's date in the clinic timezone. */
export function todayLocal(now: Date, tz = CLINIC_TZ): string {
  return localParts(now, tz).date;
}

/**
 * UTC instant for a local date + minutes-from-midnight. Returns null when the local
 * time does not exist (spring-forward gap). On fall-back the first occurrence is used.
 */
export function localToUtc(dateStr: string, minutes: number, tz = CLINIC_TZ): Date | null {
  const [y, m, d] = parts(dateStr);
  const t = new TZDate(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, tz);
  const instant = new Date(t.getTime());
  const earlier = new Date(instant.getTime() - 3_600_000);
  const e = localParts(earlier, tz);
  if (e.date === dateStr && e.minutes === minutes) return earlier;
  const back = localParts(instant, tz);
  if (back.date !== dateStr || back.minutes !== minutes) return null;
  return instant;
}

export function minutesToHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

export function hhmmToMinutes(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 24 || mm > 59 || (h === 24 && mm > 0)) return null;
  return h * 60 + mm;
}

/** "Fri 4 Dec" */
export function fmtDay(instant: Date, tz = CLINIC_TZ): string {
  return dtf(tz, { weekday: "short", day: "numeric", month: "short" }).format(instant);
}
/** "18:15" */
export function fmtTime(instant: Date, tz = CLINIC_TZ): string {
  return dtf(tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
}
/** "Friday 4 December 2026" */
export function fmtLong(instant: Date, tz = CLINIC_TZ): string {
  return dtf(tz, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(instant);
}
/** "Fri 4 Dec, 18:15" (emails and admin) */
export function fmtWhen(instant: Date, tz = CLINIC_TZ): string {
  return `${fmtDay(instant, tz)}, ${fmtTime(instant, tz)}`;
}
/** Format a calendar date string without timezone drift. */
export function fmtDateStr(
  dateStr: string,
  opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" },
): string {
  const [y, m, d] = parts(dateStr);
  return dtf("UTC", opts).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Age in whole years on `onDate` for a DOB "YYYY-MM-DD". */
export function ageOn(dob: string, onDate: string): number {
  const [by, bm, bd] = parts(dob);
  const [y, m, d] = parts(onDate);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "15 July 1959 (age 67)": unambiguous date of birth for the confirmation step. */
export function dobLabel(dob: string, today: string): string {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!p) return dob;
  return `${Number(p[3])} ${MONTH_NAMES[Number(p[2]) - 1]} ${p[1]} (age ${ageOn(dob, today)})`;
}
