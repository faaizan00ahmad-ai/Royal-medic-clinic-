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

/** "Choose a day" card with the next 5 days and the first free times (prototype home). */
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
  const data = useAvailability(service, 7);
  const [sel, setSel] = useState<string | null>(null);
  const days = data && data !== "error" ? data.days.slice(0, 7) : [];
  const chosen = sel ?? days.find((d) => d.count > 0)?.date ?? days[0]?.date ?? null;
  const slots = chosen && data && data !== "error" ? (data.slots[chosen] ?? []).slice(0, 4) : [];
  return (
    <div className="card">
      <div className="cardhead">
        <h3>Choose a day</h3>
        <span className="sel">{serviceName}</span>
      </div>
      {data === null ? <p className="mut">Loading free times…</p> : null}
      {data === "error" ? (
        <p className="mut">
          Free times could not be loaded. <Link href="/book">Open the booking page</Link>.
        </p>
      ) : null}
      {days.length ? (
        <div className="chips" role="group" aria-label="Days">
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              className={`chip${d.date === chosen ? " on" : ""}`}
              disabled={!d.count}
              aria-pressed={d.date === chosen}
              onClick={() => setSel(d.date)}
            >
              {wd(d.date)}
              <span>{dayNum(d.date)}</span>
              <small>{d.count ? `${d.count} free` : "closed"}</small>
            </button>
          ))}
        </div>
      ) : null}
      {slots.map((s) => (
        <Link
          key={s.start}
          className="li"
          href={`/book?service=${service}&date=${chosen}&time=${encodeURIComponent(s.start)}`}
        >
          <span className="ico">{s.t}</span>
          <span>
            <b>{serviceName}</b>
            <small>{doctorName}</small>
          </span>
          <span className="r">
            {priceLabel}
            <br />
            {durationMin} min
          </span>
        </Link>
      ))}
      {data && data !== "error" && chosen && !slots.length ? (
        <p className="mut">No free times this day.</p>
      ) : null}
      <p style={{ margin: "6px 0 0" }}>
        <Link className="small" href={`/book?service=${service}`}>
          See all times
        </Link>
      </p>
    </div>
  );
}
