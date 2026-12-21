import "server-only";
import type { DoctorDTO, HoursDay, LocationDTO, ReviewsView, ServiceDTO } from "@/server/domain/content";
import { addressPending } from "@/server/domain/content";
import { minutesToHHMM } from "@/lib/time";
import { normalisePhone } from "@/lib/format";
import { demoAppUrl, isDemo } from "@/server/infra/demo";

/** The site's public address (same rule as metadataBase in app/layout.tsx: the demo uses its Vercel URL). */
export const APP_URL = ((isDemo() ? demoAppUrl() : process.env.APP_URL) ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
export const CLINIC_ID = `${APP_URL}/#clinic`;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function clinicJsonLd(l: LocationDTO, hours: HoursDay[], reviews: ReviewsView) {
  return {
    "@context": "https://schema.org",
    "@type": ["MedicalClinic", "LocalBusiness"],
    "@id": CLINIC_ID,
    name: l.name,
    url: APP_URL,
    logo: `${APP_URL}/icon.svg`,
    image: `${APP_URL}/brand/og.png`,
    telephone: l.phones.map((p) => normalisePhone(p) ?? p),
    email: l.email,
    address: {
      "@type": "PostalAddress",
      // No street or Eircode until the Dublin premises are confirmed (addressPending).
      ...(addressPending(l)
        ? {}
        : {
            streetAddress: [l.addressLine1, l.addressLine2].filter(Boolean).join(", "),
            postalCode: l.eircode,
          }),
      addressLocality: l.town,
      addressRegion: l.county ?? "Co. Dublin",
      addressCountry: "IE",
    },
    ...(l.lat && l.lng ? { geo: { "@type": "GeoCoordinates", latitude: l.lat, longitude: l.lng } } : {}),
    openingHoursSpecification: hours.flatMap((d) =>
      d.ranges.map(([s, e]) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: `https://schema.org/${DAYS[d.weekday]}`,
        opens: minutesToHHMM(s),
        closes: minutesToHHMM(Math.min(e, 1439)),
      })),
    ),
    priceRange: "€25–€450",
    currenciesAccepted: "EUR",
    medicalSpecialty: "PrimaryCare",
    isAcceptingNewPatients: true,
    ...(reviews.mode === "live" && reviews.rating && reviews.count
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: reviews.rating,
            reviewCount: reviews.count,
          },
        }
      : {}),
  };
}

export function physicianJsonLd(d: DoctorDTO) {
  return {
    "@context": "https://schema.org",
    "@type": "Physician",
    name: d.name,
    medicalSpecialty: "PrimaryCare",
    description: d.bio,
    ...(d.imcNumber
      ? {
          identifier: {
            "@type": "PropertyValue",
            propertyID: "Medical Council of Ireland registration",
            value: d.imcNumber,
          },
        }
      : {}),
    hasCredential: d.qualifications
      .split("·")
      .map((q) => q.trim())
      .filter(Boolean)
      .map((q) => ({ "@type": "EducationalOccupationalCredential", name: q })),
    worksFor: { "@id": CLINIC_ID },
  };
}

export function serviceJsonLd(s: ServiceDTO) {
  const isTest = s.categorySlug === "tests" || s.categorySlug === "packages";
  return {
    "@context": "https://schema.org",
    "@type": isTest ? "MedicalTest" : "MedicalProcedure",
    name: s.name,
    description: s.shortDescription,
    url: `${APP_URL}/services/${s.slug}`,
    provider: { "@id": CLINIC_ID },
    ...(s.priceCents !== null
      ? {
          offers: {
            "@type": "Offer",
            price: (s.priceCents / 100).toFixed(2),
            priceCurrency: "EUR",
            availability: "https://schema.org/InStock",
            url: s.bookableOnline ? `${APP_URL}/book?service=${s.slug}` : `${APP_URL}/contact`,
          },
        }
      : {}),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${APP_URL}${it.path}`,
    })),
  };
}

export function faqJsonLd(faqs: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
