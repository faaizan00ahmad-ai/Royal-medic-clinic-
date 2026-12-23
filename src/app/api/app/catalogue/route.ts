import { NextResponse } from "next/server";
import {
  addressLine,
  addressPending,
  directionsUrl,
  getBookableServices,
  getCategories,
  getClinicHours,
  getLocation,
  getPublicClosures,
} from "@/server/domain/content";
import { onlinePaymentsEnabled } from "@/server/domain/payments";
import { isDemo } from "@/server/infra/demo";
import { GROUPS, PACKAGES } from "@/content/packages";
import { todayLocal } from "@/lib/time";

export const revalidate = 300;

/** Everything the app's Home, Services, Packages and Clinic screens show (one request). */
export async function GET() {
  const [services, categories, hours, location, closures] = await Promise.all([
    getBookableServices(),
    getCategories(),
    getClinicHours(),
    getLocation(),
    getPublicClosures(todayLocal(new Date())),
  ]);
  const used = new Set(services.map((s) => s.categorySlug));
  return NextResponse.json(
    {
      demo: isDemo(),
      onlinePayments: onlinePaymentsEnabled(),
      clinic: {
        name: location.name,
        address: addressPending(location) ? null : addressLine(location),
        town: location.town,
        phones: location.phones,
        email: location.email,
        directionsUrl: addressPending(location) ? null : directionsUrl(location),
        accessibility: location.accessibility,
        hours,
        closures,
      },
      categories: categories.filter((c) => used.has(c.slug)),
      services: services.map((s) => ({
        slug: s.slug,
        name: s.name,
        category: s.categorySlug,
        summary: s.shortDescription,
        highlights: s.highlights,
        durationMin: s.durationMin,
        priceCents: s.priceCents,
        priceText: s.priceText,
        paymentMode: s.paymentMode,
        eligibilityNote: s.eligibilityNote,
        preVisit: s.preVisitInstructions,
      })),
      packageGroups: GROUPS.map((g) => ({ key: g.key, name: g.name, blurb: g.blurb })),
      packages: PACKAGES.map((p) => ({
        slug: p.slug,
        group: p.group,
        name: p.name,
        tagline: p.tagline,
        duration: p.duration,
        price: p.price,
        variants: p.variants ?? [],
        summary: p.summary,
        intro: p.intro,
        included: p.included,
        tier: p.tier ?? null,
        popular: !!p.popular,
      })),
    },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } },
  );
}
