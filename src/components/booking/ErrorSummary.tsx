"use client";
import { useEffect, useRef } from "react";

export interface SummaryItem {
  /** id of the field to jump to */
  target: string;
  text: string;
}

/**
 * GOV.UK-style error summary (persona 3): one alert at the top of the step listing every
 * problem with a link to the field, focused when it appears so screen-reader and zoom users
 * land on it instead of hunting through a long page.
 */
export function ErrorSummary({
  items,
  title = "There is a problem",
}: {
  items: SummaryItem[];
  title?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const key = items.map((i) => i.target).join("|");
  useEffect(() => {
    if (!items.length) return;
    ref.current?.focus();
    ref.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refocus only when the set of errors changes
  }, [key]);
  if (!items.length) return null;
  return (
    <div
      className="alert"
      role="alert"
      tabIndex={-1}
      ref={ref}
      aria-labelledby="err-sum-t"
      style={{ border: "2px solid var(--bad)" }}
    >
      <p id="err-sum-t" style={{ fontWeight: 700 }}>
        {title}
      </p>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        {items.map((i) => (
          <li key={i.target}>
            <a
              href={`#${i.target}`}
              onClick={(e) => {
                e.preventDefault();
                const el = document.getElementById(i.target);
                const focusable = el?.matches("input,select,textarea,button")
                  ? el
                  : el?.querySelector<HTMLElement>("input,select,textarea,button");
                focusable?.focus();
                el?.scrollIntoView({ block: "center" });
              }}
            >
              {i.text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
