"use client";
import { useEffect, useState } from "react";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Date of birth as separate Day / Month / Year fields (no locale-dependent date picker, so
 * 15/07/1959 can never be read as 7 December). Emits "YYYY-MM-DD", or "" while incomplete.
 */
export function DobField({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const [d, setD] = useState("");
  const [m, setM] = useState("");
  const [y, setY] = useState("");
  useEffect(() => {
    const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (p) {
      setY(p[1]!);
      setM(String(Number(p[2])));
      setD(String(Number(p[3])));
    }
  }, [value]);
  const emit = (dd: string, mm: string, yy: string) => {
    const ok = /^\d{1,2}$/.test(dd) && /^\d{1,2}$/.test(mm) && /^\d{4}$/.test(yy);
    onChange(ok ? `${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}` : "");
  };
  const describedBy = `p-dob-h${error ? " p-dateOfBirth-e" : ""}`;
  return (
    <fieldset aria-invalid={!!error} aria-describedby={describedBy} style={{ marginBottom: 12 }}>
      <legend>Date of birth</legend>
      <span className="hint" id="p-dob-h">
        For example 15 July 1959
      </span>
      <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
        <label className="field" style={{ width: 80, marginBottom: 0 }}>
          Day
          <input
            id="p-dateOfBirth"
            inputMode="numeric"
            autoComplete="bday-day"
            maxLength={2}
            value={d}
            aria-invalid={!!error}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              setD(v);
              emit(v, m, y);
            }}
          />
        </label>
        <label className="field" style={{ minWidth: 150, marginBottom: 0 }}>
          Month
          <select
            aria-label="Month"
            autoComplete="bday-month"
            value={m}
            aria-invalid={!!error}
            onChange={(e) => {
              setM(e.target.value);
              emit(d, e.target.value, y);
            }}
          >
            <option value="">Choose</option>
            {MONTHS.map((name, i) => (
              <option key={name} value={String(i + 1)}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ width: 100, marginBottom: 0 }}>
          Year
          <input
            inputMode="numeric"
            autoComplete="bday-year"
            maxLength={4}
            value={y}
            aria-invalid={!!error}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              setY(v);
              emit(d, m, v);
            }}
          />
        </label>
      </div>
      {error ? (
        <span className="ferr" id="p-dateOfBirth-e">
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}
