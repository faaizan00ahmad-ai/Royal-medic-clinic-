"use client";
import { useEffect, useState } from "react";

export interface QuickBookService {
  slug: string;
  name: string;
  priceLabel: string;
}

interface Avail {
  days: { date: string; count: number }[];
}

const todayDublin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());

function dayLabel(d: string, today: string) {
  const diff = Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const name = new Intl.DateTimeFormat("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${d}T12:00:00Z`));
  if (diff === 0) return `Today · ${name}`;
  if (diff === 1) return `Tomorrow · ${name}`;
  return name;
}

/**
 * Quick-book bar under the hero: service + day, then straight to the time step of the wizard.
 * A plain GET form to /book, so it also works before JavaScript loads; the day list is filled
 * with days that actually have free times for the chosen service.
 */
export function QuickBook({ services }: { services: QuickBookService[] }) {
  const [service, setService] = useState(services[0]?.slug ?? "");
  const [days, setDays] = useState<{ date: string; count: number }[] | null>(null);

  useEffect(() => {
    if (!service) return;
    let alive = true;
    setDays(null);
    fetch(`/api/availability?service=${encodeURIComponent(service)}&days=14`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Avail>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setDays(d.days.filter((x) => x.count > 0)))
      .catch(() => alive && setDays([]));
    return () => {
      alive = false;
    };
  }, [service]);

  if (!services.length) return null;
  const today = todayDublin();
  return (
    <form className="qbook" action="/book" method="get" aria-label="Quick booking">
      <label className="qfield">
        <span>Service</span>
        <select name="service" value={service} onChange={(e) => setService(e.target.value)}>
          {services.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name} · {s.priceLabel}
            </option>
          ))}
        </select>
      </label>
      <label className="qfield">
        <span>Day</span>
        <select name="date" defaultValue="" key={service} disabled={days === null}>
          <option value="">{days === null ? "Checking free days…" : "First free day"}</option>
          {(days ?? []).map((d) => (
            <option key={d.date} value={d.date}>
              {dayLabel(d.date, today)} ({d.count} free)
            </option>
          ))}
        </select>
      </label>
      <button className="btn book qgo" type="submit">
        See times
      </button>
    </form>
  );
}
