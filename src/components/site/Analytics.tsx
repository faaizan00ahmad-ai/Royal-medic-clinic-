"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CONSENT_EVENT, readConsent, type ConsentState } from "@/lib/consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * GA4 with basic Consent Mode v2: nothing from Google loads until the visitor opts in.
 * Rendered only in the public (site) layout, so booking, appointment and admin pages
 * never load analytics.
 */
export function Analytics({ id }: { id: string }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!id) return;
    const load = (c: ConsentState | null) => {
      if (!c?.analytics || document.getElementById("ga4")) return;
      window.dataLayer = window.dataLayer ?? [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer!.push(args);
      };
      window.gtag("consent", "default", {
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        analytics_storage: "denied",
      });
      window.gtag("consent", "update", { analytics_storage: "granted" });
      window.gtag("js", new Date());
      window.gtag("config", id, {
        anonymize_ip: true,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      const s = document.createElement("script");
      s.id = "ga4";
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      document.head.appendChild(s);
    };
    load(readConsent());
    const onChange = (e: Event) => {
      const c = (e as CustomEvent<ConsentState>).detail;
      if (c.analytics) load(c);
      else window.gtag?.("consent", "update", { analytics_storage: "denied" });
    };
    window.addEventListener(CONSENT_EVENT, onChange);
    return () => window.removeEventListener(CONSENT_EVENT, onChange);
  }, [id]);

  useEffect(() => {
    window.gtag?.("event", "page_view", { page_path: pathname });
  }, [pathname]);

  return null;
}

/** Fire a GA event from public CTAs only (no service names: avoids health inference). */
export function track(
  event: "book_click" | "call_click" | "contact_submit",
  params: Record<string, string> = {},
) {
  window.gtag?.("event", event, params);
}
