import type { HoursDay } from "@/server/domain/content";
import { minutesToHHMM } from "@/lib/time";

const N = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Opening hours list (Mon first). Days without hours say "By appointment availability". */
export function HoursBlock({ hours, note }: { hours: HoursDay[]; note?: string }) {
  return (
    <div>
      {[1, 2, 3, 4, 5, 6, 0].map((i) => {
        const d = hours.find((h) => h.weekday === i);
        const text = d?.ranges.length
          ? d.ranges.map(([s, e]) => `${minutesToHHMM(s)} to ${minutesToHHMM(e)}`).join(", ")
          : "Subject to availability";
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
