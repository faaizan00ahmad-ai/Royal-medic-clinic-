"use client";
import { useState } from "react";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
type Range = { from: string; to: string };
type Week = Record<number, Range[]>;

const parse = (text: string): Range[] =>
  text
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const [from = "", to = ""] = p.split("-").map((x) => x.trim());
      return { from, to };
    });

/**
 * Weekly hours as open/closed switches with from/to time pickers. It writes the same
 * "18:00-22:00, 09:00-12:30" text the server already validates, one hidden field per day.
 */
export function HoursEditor({
  initial,
  copyFrom,
}: {
  initial: Record<number, string>;
  copyFrom?: { label: string; week: Record<number, string> };
}) {
  const [week, setWeek] = useState<Week>(
    () => Object.fromEntries(ORDER.map((d) => [d, parse(initial[d] ?? "")])) as Week,
  );
  const set = (d: number, ranges: Range[]) => setWeek((w) => ({ ...w, [d]: ranges }));
  return (
    <div className="hoursed">
      {copyFrom ? (
        <button
          type="button"
          className="btn ghost sm"
          onClick={() =>
            setWeek(Object.fromEntries(ORDER.map((d) => [d, parse(copyFrom.week[d] ?? "")])) as Week)
          }
        >
          Copy {copyFrom.label}
        </button>
      ) : null}
      {ORDER.map((d, i) => {
        const ranges = week[d] ?? [];
        const open = ranges.length > 0;
        const prev = i > 0 ? ORDER[i - 1]! : null;
        return (
          <fieldset className="hday" key={d}>
            <legend className="sr-only">{DAYS[d]}</legend>
            <input
              type="hidden"
              name={`d${d}`}
              value={ranges
                .filter((r) => r.from && r.to)
                .map((r) => `${r.from}-${r.to}`)
                .join(", ")}
            />
            <label className="hswitch">
              <input
                type="checkbox"
                checked={open}
                onChange={(e) => set(d, e.target.checked ? [{ from: "18:00", to: "22:00" }] : [])}
              />
              <b>{DAYS[d]}</b>
              <span className="mut small">{open ? "Open" : "Closed"}</span>
            </label>
            <div className="hranges">
              {ranges.map((r, j) => (
                <div className="hrange" key={j}>
                  <label>
                    <span className="sr-only">
                      {DAYS[d]} from (range {j + 1})
                    </span>
                    <input
                      type="time"
                      step={900}
                      value={r.from}
                      required
                      onChange={(e) =>
                        set(
                          d,
                          ranges.map((x, k) => (k === j ? { ...x, from: e.target.value } : x)),
                        )
                      }
                    />
                  </label>
                  <span aria-hidden="true">to</span>
                  <label>
                    <span className="sr-only">
                      {DAYS[d]} to (range {j + 1})
                    </span>
                    <input
                      type="time"
                      step={900}
                      value={r.to}
                      required
                      onChange={(e) =>
                        set(
                          d,
                          ranges.map((x, k) => (k === j ? { ...x, to: e.target.value } : x)),
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="linkbtn"
                    aria-label={`Remove ${DAYS[d]} range ${j + 1}`}
                    onClick={() =>
                      set(
                        d,
                        ranges.filter((_, k) => k !== j),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div className="hactions">
                {open ? (
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() => set(d, [...ranges, { from: "", to: "" }])}
                  >
                    + Add another time
                  </button>
                ) : null}
                {prev !== null && (week[prev] ?? []).length ? (
                  <button
                    type="button"
                    className="linkbtn"
                    onClick={() =>
                      set(
                        d,
                        (week[prev] ?? []).map((x) => ({ ...x })),
                      )
                    }
                  >
                    Same as {DAYS[prev]}
                  </button>
                ) : null}
              </div>
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
