import { formatEuro } from "@/lib/format";

export const TZ = "Europe/Dublin";
const L = "en-IE";

export const euro = (cents: number) => formatEuro(cents);

export function priceLabel(s: { priceCents: number; priceText: string | null }) {
  return s.priceText?.trim() ? s.priceText : euro(s.priceCents);
}

const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(L, { timeZone: TZ, ...o });
const fDay = f({ weekday: "short", day: "numeric", month: "short" });
const fLong = f({ weekday: "long", day: "numeric", month: "long" });
const fTime = f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export const dayShort = (iso: string) => fDay.format(new Date(iso));
export const dayLong = (iso: string) => fLong.format(new Date(iso));
export const time = (iso: string) => fTime.format(new Date(iso));
export const when = (iso: string) => `${dayLong(iso)} at ${time(iso)}`;

/** A YYYY-MM-DD date (clinic calendar) shown as e.g. "Fri 2 Jan". */
export function dateLabel(d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat(L, { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
}

/** Today in Dublin, YYYY-MM-DD. */
export function todayDublin(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
}

export function addDays(d: string, n: number) {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`;

export function minutesLeft(iso: string) {
  return Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 1000));
}

export function greeting() {
  const h = Number(f({ hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
