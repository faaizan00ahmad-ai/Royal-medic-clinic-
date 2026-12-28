"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cancelAction, rescheduleAction } from "./actions";

interface Avail {
  days: { date: string; count: number }[];
  slots: Record<string, { t: string; start: string }[]>;
}
const fmtDay = (d: string) =>
  new Intl.DateTimeFormat("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${d}T12:00:00Z`));

/** Cancel (with reason) and change-time controls for the manage page. */
export function ManageActions({
  token,
  serviceSlug,
  paidOnline,
}: {
  token: string;
  serviceSlug: string;
  paidOnline: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "cancel" | "move">("idle");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState("");
  const [avail, setAvail] = useState<Avail | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "move") return;
    fetch(`/api/availability?service=${serviceSlug}&days=14`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Avail>) : Promise.reject(new Error())))
      .then((d) => {
        setAvail(d);
        setDate(d.days.find((x) => x.count)?.date ?? null);
      })
      .catch(() => setMsg("Free times could not be loaded. Please phone the clinic."));
  }, [mode, serviceSlug]);

  async function doCancel() {
    setBusy(true);
    const r = await cancelAction(token, reason);
    setBusy(false);
    if (!r.ok) return setMsg(r.message);
    router.refresh();
    setMode("idle");
  }
  async function doMove() {
    if (!slot) return;
    setBusy(true);
    const r = await rescheduleAction(token, slot);
    setBusy(false);
    if (!r.ok) return setMsg(r.message);
    setMsg("");
    // UX audit (B41): say clearly that the move worked and what the new time is.
    const when = new Intl.DateTimeFormat("en-IE", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/Dublin",
    }).format(new Date(slot));
    setDone(`Done. Your appointment is now ${when} (Irish time). We have emailed you the new time.`);
    setMode("idle");
    router.refresh();
  }

  return (
    <div style={{ marginTop: 16 }}>
      {done ? (
        <p className="alert green" role="status">
          {done}
        </p>
      ) : null}
      {msg ? (
        <p className="alert" role="alert">
          {msg}
        </p>
      ) : null}
      {mode === "idle" ? (
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => setMode("move")}>
            Change time
          </button>
          <button
            type="button"
            className="btn ghost"
            style={{ color: "var(--bad)" }}
            onClick={() => setMode("cancel")}
          >
            Cancel appointment
          </button>
        </div>
      ) : null}
      {mode === "cancel" ? (
        <div className="card" style={{ background: "#f7f8fb", boxShadow: "none" }}>
          <label className="field" htmlFor="c-reason">
            Reason (optional)
            <select id="c-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Prefer not to say</option>
              <option>Feeling better</option>
              <option>Can no longer make this time</option>
              <option>Booked by mistake</option>
              <option>Seeing another doctor</option>
            </select>
          </label>
          <p className="small mut">
            {paidOnline
              ? "Your online payment will be refunded in full to the same card (5 to 10 days)."
              : "There is no charge for cancelling in time."}
          </p>
          <div className="row">
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={doCancel}
              style={{ background: "var(--bad)" }}
            >
              {busy ? "Cancelling…" : "Yes, cancel"}
            </button>
            <button type="button" className="btn ghost" onClick={() => setMode("idle")}>
              Keep my appointment
            </button>
          </div>
        </div>
      ) : null}
      {mode === "move" ? (
        <div>
          <h2 style={{ fontSize: "1.1rem", margin: "6px 0 10px" }}>Choose a new time (Irish time)</h2>
          {!avail ? <p className="mut">Loading free times…</p> : null}
          {avail ? (
            <>
              <div className="days" role="group" aria-label="Days">
                {avail.days.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    className={`day${date === d.date ? " sel" : ""}`}
                    disabled={!d.count}
                    aria-pressed={date === d.date}
                    onClick={() => {
                      setDate(d.date);
                      setSlot(null);
                    }}
                  >
                    {fmtDay(d.date)}
                    <br />
                    <span className="small">{d.count ? `${d.count} free` : "closed"}</span>
                  </button>
                ))}
              </div>
              <div className="slots">
                {(date ? (avail.slots[date] ?? []) : []).map((s) => (
                  <button
                    key={s.start}
                    type="button"
                    className={`slot${slot === s.start ? " sel" : ""}`}
                    aria-pressed={slot === s.start}
                    onClick={() => setSlot(s.start)}
                  >
                    {s.t}
                  </button>
                ))}
              </div>
            </>
          ) : null}
          <div className="row" style={{ marginTop: 14 }}>
            <button type="button" className="btn" disabled={!slot || busy} onClick={doMove}>
              {busy ? "Moving…" : "Move my appointment"}
            </button>
            <button type="button" className="btn ghost" onClick={() => setMode("idle")}>
              Back
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
