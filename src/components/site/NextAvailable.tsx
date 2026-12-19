"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

interface Slot {
  t: string;
  start: string;
}
interface Avail {
  days: { date: string; count: number }[];
  slots: Record<string, Slot[]>;
}

const N = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayNum = (d: string) => Number(d.slice(8, 10));
const wd = (d: string) => N[new Date(`${d}T12:00:00Z`).getUTCDay()]!;
const label = (d: string, today: string) => {
  const diff = Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${d}T12:00:00Z`));
};
const todayDublin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());

function useAvailability(service: string, days: number) {
  const [data, setData] = useState<Avail | null | "error">(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/availability?service=${encodeURIComponent(service)}&days=${days}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Avail>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setData(d))
      .catch(() => alive && setData("error"));
    return () => {
      alive = false;
    };
  }, [service, days]);
  return data;
}

/** Live "Next available" feature card (always fresh, never cached). */
export function NextAvailableCard({
  service,
  serviceName,
  meta,
}: {
  service: string;
  serviceName: string;
  meta: string;
}) {
  const data = useAvailability(service, 21);
  let title = "Checking free times…";
  let href = `/book?service=${service}`;
  if (data === "error") title = "See free times";
  else if (data) {
    const first = data.days.find((d) => d.count > 0);
    const slot = first ? data.slots[first.date]?.[0] : undefined;
    if (first && slot) {
      title = `${label(first.date, todayDublin())} at ${slot.t}`;
      href = `/book?service=${service}&date=${first.date}&time=${encodeURIComponent(slot.start)}`;
    } else title = "No free times in the next three weeks";
  }
  return (
    <div className="card feature next">
      <p className="eyebrow">Next available</p>
      <h2 aria-live="polite">{title}</h2>
      <p>
        {serviceName} · {meta}
      </p>
      <Link className="btn light" href={href}>
        Book this time
      </Link>
    </div>
  );
}

/**
 * Hero booking card: leads with the next free time, then lets the patient pick between the next open
 * days only (closed days are left out, so the card never reads as "hard to get an appointment").
 */
export function DayPickerCard({
  service,
  serviceName,
  doctorName,
  priceLabel,
  durationMin,
}: {
  service: string;
  serviceName: string;
  doctorName: string;
  priceLabel: string;
  durationMin: number;
}) {
  const data = useAvailability(service, 21);
  const [sel, setSel] = useState<string | null>(null);
  const days = data && data !== "error" ? data.days.filter((d) => d.count > 0).slice(0, 5) : [];
  const first = days[0];
  const firstSlot = first && data && data !== "error" ? data.slots[first.date]?.[0] : undefined;
  const chosen = sel ?? first?.date ?? null;
  const slots = chosen && data && data !== "error" ? (data.slots[chosen] ?? []).slice(0, 4) : [];
  const today = todayDublin();
  return (
    <div className="card nextcard">
      <p className="eyebrow">Next available</p>
      <p className="nexttime" aria-live="polite">
        {data === null
          ? "Checking free times…"
          : data === "error"
            ? "See free times online"
            : first && firstSlot
              ? `${label(first.date, today)} at ${firstSlot.t}`
              : "No free times in the next three weeks"}
      </p>
      <p className="nextmeta">
        {serviceName} · {priceLabel} · {durationMin} min
        {doctorName ? ` · ${doctorName}` : ""}
      </p>
      {data === "error" ? (
        <p className="mut">
          Free times could not be loaded. <Link href="/book">Open the booking page</Link>.
        </p>
      ) : null}
      {days.length > 1 ? (
        <div className="chips" role="group" aria-label="Days with free times">
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              className={`chip${d.date === chosen ? " on" : ""}`}
              aria-pressed={d.date === chosen}
              onClick={() => setSel(d.date)}
            >
              {wd(d.date)}
              <span>{dayNum(d.date)}</span>
              <small>{d.count} free</small>
            </button>
          ))}
        </div>
      ) : null}
      {slots.length ? (
        <div className="slotrow" role="list" aria-label="Free times">
          {slots.map((s) => (
            <Link
              key={s.start}
              role="listitem"
              className="slot"
              href={`/book?service=${service}&date=${chosen}&time=${encodeURIComponent(s.start)}`}
              aria-label={`Book ${serviceName} on ${chosen ? label(chosen, today) : ""} at ${s.t}`}
            >
              {s.t}
            </Link>
          ))}
        </div>
      ) : null}
      <p style={{ margin: "10px 0 0" }}>
        <Link className="small" href={`/book?service=${service}`}>
          See all times
        </Link>
      </p>
    </div>
  );
}
