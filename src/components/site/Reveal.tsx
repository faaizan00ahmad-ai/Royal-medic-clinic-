"use client";

import { useContentKey } from "@/components/motion/useContentKey";
import { useEffect } from "react";

const SELECTOR = [
  ".sx-sec h2",
  ".sx-sec .sx-lead",
  ".sx-sec .eyebrow",
  ".sx-three li",
  ".sx-pills li",
  ".sx-svc li",
  ".sx-doc",
  ".sx-vcard",
  ".sx-film",
  ".sx-loc > *",
  ".sx-faq details",
  ".pk-sec h2",
  ".pk-ghead",
  ".pk-compare",
  ".pk-how li",
  ".pk-main > section",
  // inner pages
  "main > .sec .rcard",
  "main > .sec h2",
  "main > .sec details",
  "main > .sec .railsec",
  "main > .sec .pk-banner",
  ".pk-related",
].join(",");

/**
 * Scroll reveal for the public site: content fades up as it enters the viewport.
 * Content stays visible without JavaScript and for visitors who prefer reduced motion.
 */
export function Reveal() {
  const path = useContentKey();
  useEffect(() => {
    const root = document.querySelector(".sanct");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Cards that stand up in 3D (Scroll3D) bring their own entrance; never animate an element twice.
    const els = Array.from(root.querySelectorAll<HTMLElement>(SELECTOR)).filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight * 0.9 && !el.closest("[data-tilt]"),
    );
    els.forEach((el) => {
      const sibs = el.parentElement ? Array.from(el.parentElement.children) : [];
      el.style.setProperty("--rv-d", `${Math.min(Math.max(sibs.indexOf(el), 0), 6) * 70}ms`);
      el.classList.add("rv");
    });
    root.classList.add("rv-on");
    const pending = new Set(els);
    const show = (el: Element) => {
      el.classList.add("in");
      pending.delete(el as HTMLElement);
      io.unobserve(el);
    };
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          // Also reveal anything already scrolled past (top above the screen).
          if (e.isIntersecting || e.boundingClientRect.top < 0) show(e.target);
        }),
      { rootMargin: "0px 0px -6% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    // A fast flick on a phone can carry an element from below the screen to above it between two
    // frames: the observer then never reports it as visible and it would stay hidden. On every
    // scroll, reveal whatever has reached the screen or gone past it.
    let queued = false;
    const sweep = () => {
      queued = false;
      const limit = window.innerHeight * 0.94;
      for (const el of pending) if (el.getBoundingClientRect().top < limit) show(el);
      if (!pending.size) window.removeEventListener("scroll", onScroll);
    };
    const onScroll = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(sweep);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [path]);
  return null;
}
