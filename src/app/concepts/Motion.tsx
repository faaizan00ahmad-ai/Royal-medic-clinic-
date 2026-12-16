"use client";

import { useEffect } from "react";

/**
 * Scroll reveal for the concept pages: adds `cx-anim` to the root (so content stays visible
 * without JS), then fades each block up as it enters the viewport, siblings slightly staggered.
 */
export const REVEAL_SELECTOR =
  "[data-rv], .cx section:not(:first-of-type) h2, .cx section:not(:first-of-type) > p, .c1-areas li, .c1-three article, .c2-card, .c3-three article, .c3-pills a, .c4-cards article, .c1-filmframe, .c2-film, .c3-film, .c4-filmframe";

export function Motion() {
  useEffect(() => {
    const root = document.querySelector(".cx");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    els.forEach((el) => {
      const sibs = el.parentElement ? Array.from(el.parentElement.children) : [];
      el.style.setProperty("--rv-d", `${Math.min(sibs.indexOf(el), 6) * 80}ms`);
      el.classList.add("rv");
    });
    root.classList.add("cx-anim");
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
