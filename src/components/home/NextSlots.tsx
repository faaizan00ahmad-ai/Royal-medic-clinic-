"use client";
import { createContext, useContext, useEffect, useState } from "react";

interface Next {
  date: string;
  t: string;
  start: string;
}
type State = Record<string, Next | null> | null | "error";

const Ctx = createContext<State>(null);

const todayDublin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());
function dayLabel(d: string): string {
  const diff = Math.round(
    (Date.parse(`${d}T12:00:00Z`) - Date.parse(`${todayDublin()}T12:00:00Z`)) / 86_400_000,
  );
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${d}T12:00:00Z`));
}

/** Loads the next free slot for every service on the page in one request (always fresh, never cached). */
export function NextSlotsProvider({ slugs, children }: { slugs: string[]; children: React.ReactNode }) {
  const [data, setData] = useState<State>(null);
  const key = slugs.slice(0, 12).join(",");
  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch(`/api/availability/next-batch?services=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) =>
        r.ok
          ? (r.json() as Promise<Record<string, Next | null>>)
          : Promise.reject(new Error(String(r.status))),
      )
      .then((d) => alive && setData(d))
      .catch(() => alive && setData("error"));
    return () => {
      alive = false;
    };
  }, [key]);
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>;
}

/** "Next: Fri 4 Dec, 18:30" line for a service card. Shows nothing rather than a guess. */
export function NextSlotBadge({ slug }: { slug: string }) {
  const data = useContext(Ctx);
  if (data === "error") return null;
  if (data === null) return <span className="snext wait">Checking free times…</span>;
  const n = data[slug];
  if (!n) return <span className="snext none">No online times in the next 3 weeks</span>;
  return (
    <span className="snext">
      <i aria-hidden="true" />
      Next: {dayLabel(n.date)}, {n.t}
    </span>
  );
}
