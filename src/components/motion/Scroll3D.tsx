"use client";

import { useContentKey } from "@/components/motion/useContentKey";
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
  const path = useContentKey();
  useEffect(() => {
    const root = document.querySelector(".sanct");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Inner pages: their content cards stand up in 3D too (a gentler tilt, see .tilt-soft).
    for (const card of root.querySelectorAll<HTMLElement>("main > .sec .card:not(.feature):not(.nextcard)")) {
      if (card.closest("[data-tilt], .sp, .s3-stage")) continue;
      card.dataset.tilt = "";
      card.classList.add("tilt-soft");
    }
    const tilts = Array.from(root.querySelectorAll<HTMLElement>("[data-tilt]"));
    const stickies = Array.from(root.querySelectorAll<HTMLElement>("[data-s3]"));
    if (!tilts.length && !stickies.length) return;
    root.classList.add("s3-on");
    // Only measure the cards and sections near the screen (not every card on a long page, every frame).
    const near = new Set<HTMLElement>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) near.add(el);
          else {
            near.delete(el);
            // Leaving the zone (possibly after a fast flick): settle on the final state, so a card
            // that has gone past is left standing, never lying flat and faded.
            if (e.boundingClientRect.top < 0) {
              if (el.hasAttribute("data-tilt")) el.style.setProperty("--p", "0");
              if (el.hasAttribute("data-s3")) el.style.setProperty("--s3", "1");
            }
          }
        }
        onScroll();
      },
      { rootMargin: "50% 0px" },
    );
    for (const el of [...tilts, ...stickies]) io.observe(el);
    let queued = false;
    const frame = () => {
      queued = false;
      const vh = window.innerHeight;
      for (const el of tilts) {
        if (!near.has(el)) continue;
        const top = el.getBoundingClientRect().top;
        el.style.setProperty("--p", clamp((top - vh * 0.62) / (vh * 0.36)).toFixed(3));
      }
      for (const sec of stickies) {
        if (!near.has(sec)) continue;
        const r = sec.getBoundingClientRect();
        const p = clamp(-r.top / Math.max(1, r.height - vh));
        sec.style.setProperty("--s3", p.toFixed(4));
        // 3D carousel: only the card facing the reader takes taps, so cards turned to the side or
        // behind never sit on top of it (crowded tap targets on phones).
        const faces = sec.querySelectorAll<HTMLElement>(".s3-face");
        if (faces.length) {
          const front = Math.round(p * (faces.length - 1));
          faces.forEach((f, i) => f.classList.toggle("front", i === front));
        }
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
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      root.classList.remove("s3-on");
      for (const f of root.querySelectorAll(".s3-face.front")) f.classList.remove("front");
      for (const card of root.querySelectorAll<HTMLElement>(".tilt-soft")) {
        card.classList.remove("tilt-soft");
        delete card.dataset.tilt;
        card.style.removeProperty("--p");
      }
    };
  }, [path]);
  return null;
}
