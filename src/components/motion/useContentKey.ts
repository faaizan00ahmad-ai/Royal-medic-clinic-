"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A key that changes when a new page's content is in the DOM: on every URL change, and again when
 * the loading skeleton (src/app/(site)/loading.tsx) is replaced by the real page. The URL changes
 * when the skeleton appears, so effects keyed on the path alone would run against the skeleton and
 * never see the page that streams in after it.
 */
export function useContentKey(): string {
  const path = usePathname();
  const [gen, setGen] = useState(0);
  useEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    let loading = !!main.querySelector(".page-loading");
    const mo = new MutationObserver(() => {
      const now = !!main.querySelector(".page-loading");
      if (loading && !now) setGen((g) => g + 1);
      loading = now;
    });
    mo.observe(main, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  return `${path}#${gen}`;
}
