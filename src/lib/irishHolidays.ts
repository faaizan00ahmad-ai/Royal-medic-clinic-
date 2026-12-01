/**
 * Irish public (bank) holidays for a calendar year, as "YYYY-MM-DD" on the day itself.
 * Pure and isomorphic. Substitute days (when a fixed holiday falls at a weekend) are not
 * listed: the clinic opens Friday and Saturday evenings, so only the actual date matters.
 * Source: Citizens Information, "Public holidays in Ireland" (10 days since 2023).
 */
import { addDays, weekdayOf } from "./time";

export interface Holiday {
  date: string;
  name: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Easter Sunday (Anonymous Gregorian algorithm). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(year, month, day);
}

function firstMonday(year: number, month: number): string {
  const first = ymd(year, month, 1);
  return addDays(first, (8 - weekdayOf(first)) % 7);
}

function lastMonday(year: number, month: number): string {
  const last = addDays(ymd(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1), -1);
  return addDays(last, -((weekdayOf(last) + 6) % 7));
}

export function irishPublicHolidays(year: number): Holiday[] {
  const feb1 = ymd(year, 2, 1);
  return [
    { date: ymd(year, 1, 1), name: "New Year's Day" },
    // St Brigid's Day: first Monday in February, or 1 February when that is a Friday.
    { date: weekdayOf(feb1) === 5 ? feb1 : firstMonday(year, 2), name: "St Brigid's Day" },
    { date: ymd(year, 3, 17), name: "St Patrick's Day" },
    { date: addDays(easterSunday(year), 1), name: "Easter Monday" },
    { date: firstMonday(year, 5), name: "May bank holiday" },
    { date: firstMonday(year, 6), name: "June bank holiday" },
    { date: firstMonday(year, 8), name: "August bank holiday" },
    { date: lastMonday(year, 10), name: "October bank holiday" },
    { date: ymd(year, 12, 25), name: "Christmas Day" },
    { date: ymd(year, 12, 26), name: "St Stephen's Day" },
  ];
}
