import type { HoursDay } from "@/server/domain/content";
import { minutesToHHMM } from "@/lib/time";

const N = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const DEFAULT_NOTE = "Extra sessions are sometimes added on other days: see online booking for free times.";

/** Opening hours list (Mon first). Days without regular hours say "Closed"; a note explains extra sessions. */
export function HoursBlock({ hours, note = DEFAULT_NOTE }: { hours: HoursDay[]; note?: string }) {
  return (
    <div>
      {[1, 2, 3, 4, 5, 6, 0].map((i) => {
        const d = hours.find((h) => h.weekday === i);
        const text = d?.ranges.length
          ? d.ranges.map(([s, e]) => `${minutesToHHMM(s)} to ${minutesToHHMM(e)}`).join(", ")
          : "Closed";
        return (
          <div className="hrsrow" key={i}>
            <span>{N[i]}</span>
            <b style={d?.ranges.length ? undefined : { color: "var(--mut)", fontWeight: 500 }}>{text}</b>
          </div>
        );
      })}
      {note ? (
        <p className="small mut" style={{ margin: "10px 0 0" }}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
