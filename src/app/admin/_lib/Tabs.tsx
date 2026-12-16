"use client";
import { Children, useEffect, useRef, useState } from "react";

/**
 * Simple tabs for long admin pages. Every panel stays in the page (forms keep their
 * values); only the chosen one is shown. Leaving a tab with unsaved edits asks first.
 */
export function Tabs({ labels, children }: { labels: string[]; children: React.ReactNode }) {
  const panels = Children.toArray(children);
  const [on, setOn] = useState(0);
  const dirty = useRef<Set<number>>(new Set());
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current.size) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const go = (i: number) => {
    if (i === on) return;
    if (
      dirty.current.has(on) &&
      !window.confirm("You have unsaved changes on this tab. Leave without saving?")
    )
      return;
    dirty.current.delete(on);
    setOn(i);
  };
  return (
    <div className="tabs">
      <div className="tablist" role="tablist" aria-label="Sections">
        {labels.map((l, i) => (
          <button
            key={l}
            type="button"
            role="tab"
            id={`tab-${i}`}
            aria-selected={i === on}
            aria-controls={`panel-${i}`}
            className={`fchip${i === on ? " on" : ""}`}
            onClick={() => go(i)}
          >
            {l}
          </button>
        ))}
      </div>
      {panels.map((p, i) => (
        <div
          key={i}
          role="tabpanel"
          id={`panel-${i}`}
          aria-labelledby={`tab-${i}`}
          hidden={i !== on}
          onInput={() => dirty.current.add(i)}
          onSubmit={() => dirty.current.delete(i)}
        >
          {p}
        </div>
      ))}
    </div>
  );
}
