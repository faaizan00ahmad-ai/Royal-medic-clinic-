import "server-only";
import { z } from "zod";
import { db } from "@/server/infra/db";
import { env } from "@/server/infra/env";
import { getSetting, setSetting } from "@/server/infra/settings";
import { invalidate, TAGS } from "@/server/infra/cache";

const PlacesResponse = z.object({
  rating: z.number().optional(),
  userRatingCount: z.number().int().optional(),
  googleMapsUri: z.string().optional(),
  reviews: z
    .array(
      z.object({
        rating: z.number().optional(),
        relativePublishTimeDescription: z.string().optional(),
        text: z.object({ text: z.string() }).optional(),
        originalText: z.object({ text: z.string() }).optional(),
        authorAttribution: z.object({ displayName: z.string().optional() }).optional(),
      }),
    )
    .optional(),
});

/** Server-side Places API (New) fetch; result cached in Setting.reviews (no visitor requests to Google). */
export async function refreshReviews(): Promise<{ ok: boolean; reason?: string }> {
  const key = env().GOOGLE_PLACES_API_KEY;
  const current = await getSetting("reviews");
  const placeId = current.placeId || env().GOOGLE_PLACE_ID;
  if (!key || !placeId) return { ok: false, reason: "not-configured" };
  let res: Response;
  try {
    res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en`,
      {
        headers: {
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri",
        },
        cache: "no-store",
        // A slow Google response must not hold the daily job open.
        signal: AbortSignal.timeout(10_000),
      },
    );
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return { ok: false, reason: "timeout" };
    throw e;
  }
  if (!res.ok) return { ok: false, reason: `http-${res.status}` };
  const data = PlacesResponse.parse(await res.json());
  await setSetting(db, "reviews", {
    ...current,
    cache: {
      rating: data.rating ?? 0,
      count: data.userRatingCount ?? 0,
      mapsUri: data.googleMapsUri ?? "",
      reviews: (data.reviews ?? []).slice(0, 5).map((r) => ({
        author: r.authorAttribution?.displayName ?? "Google user",
        rating: r.rating ?? 0,
        relativeTime: r.relativePublishTimeDescription ?? "",
        text: r.text?.text ?? r.originalText?.text ?? "",
      })),
    },
    fetchedAt: new Date().toISOString(),
  });
  invalidate([TAGS.reviews]);
  return { ok: true };
}
