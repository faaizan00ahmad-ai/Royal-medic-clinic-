"use client";
import { useEffect } from "react";

const KEY = "rm-warm";
const EVERY_MS = 4 * 60_000; // the free database sleeps after about 5 idle minutes

/**
 * Keep-warm on visit. Public pages come from the cache and open fast even when the database is
 * asleep; booking needs the database. So once a page has loaded, the browser sends one tiny request
 * (/api/health runs "SELECT 1") that wakes the database in the background, and repeats it at most
 * every four minutes while the visitor is actually using the page (scrolling, tapping or typing in
 * the last four minutes). A tab left open and untouched stops pinging, so the database can sleep
 * and the free compute allowance is not used up.
 */
export function WarmUp() {
  useEffect(() => {
    let lastActive = Date.now();
    const active = () => {
      lastActive = Date.now();
    };
    const ping = () => {
      try {
        const last = Number(sessionStorage.getItem(KEY) ?? 0);
        if (Date.now() - last < EVERY_MS) return;
        sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        // storage blocked: still ping once
      }
      void fetch("/api/health", { cache: "no-store", keepalive: true }).catch(() => {});
    };
    if ("requestIdleCallback" in window) window.requestIdleCallback(ping);
    else setTimeout(ping, 1200);
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, active, { passive: true });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - lastActive < EVERY_MS) ping();
    }, EVERY_MS);
    return () => {
      window.clearInterval(timer);
      for (const e of events) window.removeEventListener(e, active);
    };
  }, []);
  return null;
}
