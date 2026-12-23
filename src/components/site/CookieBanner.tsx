"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { OPEN_CONSENT_EVENT, readConsent, writeConsent } from "@/lib/consent";

/**
 * First-party cookie banner. "Accept all", "Reject all" and "Settings" carry equal
 * visual weight (DPC guidance). Nothing non-essential loads before a choice.
 */
export function CookieBanner() {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [maps, setMaps] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const c = readConsent();
    if (!c) setOpen(true);
    else {
      setAnalytics(c.analytics);
      setMaps(c.maps);
    }
    const reopen = () => {
      const cur = readConsent();
      setAnalytics(cur?.analytics ?? false);
      setMaps(cur?.maps ?? false);
      setSettings(true);
      setOpen(true);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    prevFocus.current = active instanceof HTMLElement && active !== document.body ? active : null;
    ref.current?.focus({ preventScroll: true });
  }, [open]);

  // While the banner is open on a phone, the sticky Call/Book bar steps aside (CSS: body.cookie-open .mbar).
  useEffect(() => {
    document.body.classList.toggle("cookie-open", open);
    return () => document.body.classList.remove("cookie-open");
  }, [open]);

  if (!open) return null;
  const choose = (a: boolean, m: boolean) => {
    writeConsent({ analytics: a, maps: m });
    setOpen(false);
    // Persona 7: put focus back where the person was (or the main content), not on <body>.
    const back = prevFocus.current?.isConnected ? prevFocus.current : document.getElementById("main");
    if (back && !back.hasAttribute("tabindex") && back.id === "main") back.setAttribute("tabindex", "-1");
    // preventScroll: focusing <main> must not jump the page under the sticky header.
    requestAnimationFrame(() => back?.focus({ preventScroll: true }));
  };

  return (
    <div className="cookie" role="dialog" aria-modal="false" aria-labelledby="ck-t" tabIndex={-1} ref={ref}>
      <h2 id="ck-t">Cookies on this website</h2>
      <p className="small mut" style={{ margin: "0 0 12px" }}>
        We use necessary cookies to make booking work. With your permission we also use Google Analytics to
        understand visits, and Google Maps to show our location. Booking and appointment pages never use
        analytics. <Link href="/cookies">Cookie policy</Link>
      </p>
      {settings ? (
        <div style={{ marginBottom: 10 }}>
          <label className="chk">
            <input type="checkbox" checked disabled /> Necessary (always on)
          </label>
          <label className="chk">
            <input type="checkbox" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} />{" "}
            Analytics (Google Analytics)
          </label>
          <label className="chk">
            <input type="checkbox" checked={maps} onChange={(e) => setMaps(e.target.checked)} /> Maps (Google
            Maps)
          </label>
        </div>
      ) : null}
      <div className="row">
        <button type="button" className="btn" onClick={() => choose(true, true)}>
          Accept all
        </button>
        <button type="button" className="btn" onClick={() => choose(false, false)}>
          Reject all
        </button>
        {settings ? (
          <button type="button" className="btn" onClick={() => choose(analytics, maps)}>
            Save choices
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => setSettings(true)}>
            Settings
          </button>
        )}
      </div>
    </div>
  );
}

export function CookieSettingsLink() {
  return (
    <button
      type="button"
      className="linkbtn"
      onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}
      style={{
        background: "none",
        border: 0,
        padding: "0 8px 0 0",
        color: "var(--mut)",
        textDecoration: "underline",
        cursor: "pointer",
        minHeight: 44,
        font: "inherit",
      }}
    >
      Cookie settings
    </button>
  );
}
