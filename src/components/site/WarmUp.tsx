"use client";
import { useEffect } from "react";

const KEY = "rm-warm";
const EVERY_MS = 4 * 60_000; // the free database sleeps after about 5 idle minutes

/**
 * Keep-warm on visit. Public pages come from the cache and open fast even when the database is
 * asleep; booking needs the database. So once a page has loaded, the browser sends one tiny request
 * (/api/health runs "SELECT 1") that wakes the database in the background, and repeats it at most
 * every four minutes while the visitor stays. By the time they press "Book", it is awake.
 * Uses database time only while real visitors are on the site (no scheduled pings).
 */
export function WarmUp() {
  useEffect(() => {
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
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") ping();
    }, EVERY_MS);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}
