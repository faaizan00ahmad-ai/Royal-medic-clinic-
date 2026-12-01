import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { log } from "./logger";

/** Per-entity cache tags (architecture.md §10.2). Availability never uses these caches. */
export const TAGS = {
  services: "services",
  service: (slug: string) => `service:${slug}`,
  prices: "prices",
  doctors: "doctors",
  hours: "hours",
  closures: "closures",
  content: (key: string) => `content:${key}`,
  contentAll: "content",
  faqs: "faqs",
  gallery: "gallery",
  location: "location",
  reviews: "reviews",
  settings: "settings",
} as const;

/** Safety-net ISR window (SYNC-03: converge within 5 minutes even if a revalidation is lost). */
export const SAFETY_REVALIDATE_SEC = 300;

/** Revalidate tags after a committed admin change. Never throws (SYNC-03 AC1). */
export function invalidate(tags: string[]): boolean {
  let ok = true;
  for (const t of new Set(tags)) {
    try {
      revalidateTag(t);
    } catch (e) {
      ok = false;
      // Outside a request (seed, tests, scripts) there is nothing to revalidate.
      if (process.env.NODE_ENV !== "test") log.warn("cache.revalidate_failed", { tag: t, err: e });
    }
  }
  return ok;
}

/** Wrap a read in the Next data cache with tags. */
export function cached<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  key: string[],
  tags: string[],
) {
  return unstable_cache(fn, key, { tags, revalidate: SAFETY_REVALIDATE_SEC });
}
