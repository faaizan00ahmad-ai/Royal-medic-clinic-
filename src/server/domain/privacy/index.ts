import "server-only";
import { db } from "@/server/infra/db";

export { runRetention, retentionReviewList } from "./retention";

export async function logCookieConsent(c: { id: string; v: string; analytics: boolean; maps: boolean }) {
  // Upsert by the random id stored in the visitor's cookie: one row per choice change is enough.
  await db.cookieConsent.create({
    data: { analytics: c.analytics, maps: c.maps, reviews: false, version: c.v },
  });
}
