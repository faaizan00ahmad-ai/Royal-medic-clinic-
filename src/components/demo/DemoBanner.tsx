"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const KEY = "rm_demo_note_closed";

/** CLIENT DEMO: one slim, closable notice at the top of public pages (admin shows its own bar). */
export function DemoBanner() {
  const path = usePathname();
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    try {
      setClosed(sessionStorage.getItem(KEY) === "1");
    } catch {
      /* storage blocked: keep showing it */
    }
  }, []);
  if (closed || path?.startsWith("/admin")) return null;
  return (
    <div className="demo-banner" role="note">
      <span>
        <b>Demo site:</b> test data only. Payments are simulated and no emails are sent.
      </span>
      <button
        type="button"
        className="demo-close"
        aria-label="Hide demo notice"
        onClick={() => {
          setClosed(true);
          try {
            sessionStorage.setItem(KEY, "1");
          } catch {
            /* ignore */
          }
        }}
      >
        ×
      </button>
    </div>
  );
}
