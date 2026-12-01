"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Every 15 s while visible: refresh admin data when appointments change (architecture.md §10.3). */
export function DiaryPoller() {
  const router = useRouter();
  const last = useRef<string | null>(null);
  const [toast, setToast] = useState("");
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/admin/diary-version", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as {
          v: string;
          latest?: { createdAt: string; startsAt: string; serviceName: string } | null;
        };
        if (last.current && last.current !== j.v) {
          router.refresh();
          if (j.latest && Date.now() - Date.parse(j.latest.createdAt) < 60_000) {
            const when = new Intl.DateTimeFormat("en-IE", {
              weekday: "short",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
              timeZone: "Europe/Dublin",
            }).format(new Date(j.latest.startsAt));
            setToast(`New online booking: ${when} ${j.latest.serviceName}`);
            setTimeout(() => setToast(""), 6000);
          }
        }
        last.current = j.v;
      } catch {
        /* offline: try again next tick */
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 15_000);
    const onVis = () => document.visibilityState === "visible" && void tick();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [router]);
  return toast ? (
    <div className="toast" role="status" aria-live="polite">
      {toast}
    </div>
  ) : null;
}
