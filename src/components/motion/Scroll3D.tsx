"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Drives the four 3D scroll effects with CSS variables (no animation library):
 * - [data-tilt]: cards lie flat below the fold and stand up as they scroll in (--p: 1 → 0)
 * - [data-s3]: tall sticky sections report their progress 0 → 1 in --s3
 *   (depth parallax, 3D carousel, door reveal).
 * Nothing runs for visitors who prefer reduced motion; the CSS shows the static layout.
 */
export function Scroll3D() {
  const path = usePathname();
  useEffect(() => {
    const root = document.querySelector(".sanct");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tilts = Array.from(root.querySelectorAll<HTMLElement>("[data-tilt]"));
    const stickies = Array.from(root.querySelectorAll<HTMLElement>("[data-s3]"));
    if (!tilts.length && !stickies.length) return;
    root.classList.add("s3-on");
    let queued = false;
    const frame = () => {
      queued = false;
      const vh = window.innerHeight;
      for (const el of tilts) {
        const top = el.getBoundingClientRect().top;
        el.style.setProperty("--p", clamp((top - vh * 0.62) / (vh * 0.36)).toFixed(3));
      }
      for (const sec of stickies) {
        const r = sec.getBoundingClientRect();
        sec.style.setProperty("--s3", clamp(-r.top / Math.max(1, r.height - vh)).toFixed(4));
      }
    };
    const onScroll = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(frame);
      }
    };
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      root.classList.remove("s3-on");
    };
  }, [path]);
  return null;
}
