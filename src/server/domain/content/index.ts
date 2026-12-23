import "server-only";
/**
 * Public content reads (cached with per-entity tags; admin mutations invalidate them).
 * Returns plain serialisable DTOs because the Next data cache JSON-encodes results.
 */
import { db } from "@/server/infra/db";
import { cached, TAGS } from "@/server/infra/cache";
import { getSetting } from "@/server/infra/settings";
import { env } from "@/server/infra/env";
import { CONTENT_DEFAULTS, CONTENT_SCHEMAS, type ContentKey, type ContentValue } from "@/lib/content";
import { dbDateToStr } from "@/lib/time";

export interface LocationDTO {
  id: string;
  name: string;
  addressLine1: string;
  addressLine2: string | null;
  town: string;
  county: string | null;
  eircode: string;
  phones: string[];
  email: string;
  lat: number | null;
  lng: number | null;
  googlePlaceId: string | null;
  accessibility: string;
  timezone: string;
  updatedAt: string;
}

export interface ServiceDTO {
  id: string;
  slug: string;
  name: string;
  categorySlug: string | null;
  categoryName: string | null;
  shortDescription: string;
  body: string;
  highlights: string[];
  durationMin: number;
  priceCents: number | null;
  priceText: string | null;
  paymentMode: "ONLINE_ONLY" | "CLINIC_ONLY" | "BOTH";
  channels: ("IN_PERSON" | "PHONE" | "VIDEO")[];
  bookableOnline: boolean;
  showOnPrices: boolean;
  eligibilityNote: string | null;
  preVisitInstructions: string | null;
  imageUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  h1: string | null;
  faqs: { q: string; a: string }[];
  updatedAt: string;
}

export interface DoctorDTO {
  id: string;
  slug: string;
  name: string;
  title: string;
  qualifications: string;
  imcNumber: string | null;
  bio: string;
  expertise: string[];
  yearsExperience: number | null;
  photoUrl: string | null;
  bookableOnline: boolean;
  updatedAt: string;
}

const loadLocation = cached(
  async (): Promise<LocationDTO | null> => {
    const l = await db.location.findFirst({ where: { active: true }, orderBy: { sort: "asc" } });
    if (!l) return null;
    return {
      id: l.id,
      name: l.name,
      addressLine1: l.addressLine1,
      addressLine2: l.addressLine2,
      town: l.town,
      county: l.county,
      eircode: l.eircode,
      phones: l.phones,
      email: l.email,
      lat: l.lat,
      lng: l.lng,
      googlePlaceId: l.googlePlaceId,
      accessibility: l.accessibility,
      timezone: l.timezone,
      updatedAt: l.updatedAt.toISOString(),
    };
  },
  ["location"],
  [TAGS.location],
);

/** Shown while the Dublin premises are still being agreed (client, 21 Dec 2026). */
export const ADDRESS_PENDING_TEXT = "Clinic address to be confirmed";

const FALLBACK_LOCATION: LocationDTO = {
  id: "",
  name: "Royal Medics Clinic",
  addressLine1: ADDRESS_PENDING_TEXT,
  addressLine2: null,
  town: "Dublin",
  county: "Co. Dublin",
  eircode: "",
  phones: ["051 876531"],
  email: "info@royalclinicmedics.ie",
  lat: null,
  lng: null,
  googlePlaceId: null,
  accessibility: "",
  timezone: "Europe/Dublin",
  updatedAt: new Date(0).toISOString(),
};

export async function getLocation(): Promise<LocationDTO> {
  return (await loadLocation()) ?? FALLBACK_LOCATION;
}

/**
 * True until the admin enters the full clinic address with an Eircode. Pages then show "Dublin"
 * only and hide directions and maps, so nobody is sent to the wrong place.
 */
export function addressPending(l: Pick<LocationDTO, "eircode">): boolean {
  return !l.eircode.trim();
}

export function addressLine(l: LocationDTO): string {
  if (addressPending(l)) return `${l.town} (${ADDRESS_PENDING_TEXT.toLowerCase()})`;
  return [l.addressLine1, l.addressLine2, `${l.town} ${l.eircode}`].filter(Boolean).join(", ");
}

export function directionsUrl(l: LocationDTO): string {
  const q = encodeURIComponent(`${l.addressLine2 ?? l.addressLine1}, ${l.town}, ${l.eircode}, Ireland`);
  return `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

type ServiceRow = Awaited<ReturnType<typeof queryServices>>[number];
function queryServices() {
  return db.service.findMany({
    where: { active: true },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
    include: { category: true },
  });
}
function toServiceDTO(s: ServiceRow): ServiceDTO {
  const faqs = Array.isArray(s.faqs)
    ? (s.faqs as unknown[]).filter(
        (f): f is { q: string; a: string } =>
          typeof f === "object" &&
          f !== null &&
          typeof (f as { q?: unknown }).q === "string" &&
          typeof (f as { a?: unknown }).a === "string",
      )
    : [];
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    categorySlug: s.category?.slug ?? null,
    categoryName: s.category?.name ?? null,
    shortDescription: s.shortDescription,
    body: s.body,
    highlights: s.highlights,
    durationMin: s.durationMin,
    priceCents: s.priceCents,
    priceText: s.priceText,
    paymentMode: s.paymentMode,
    channels: s.channels,
    bookableOnline: s.bookableOnline,
    showOnPrices: s.showOnPrices,
    eligibilityNote: s.eligibilityNote,
    preVisitInstructions: s.preVisitInstructions,
    imageUrl: s.imageUrl,
    seoTitle: s.seoTitle,
    seoDescription: s.seoDescription,
    h1: s.h1,
    faqs,
    updatedAt: s.updatedAt.toISOString(),
  };
}

export const getServices = cached(
  async (): Promise<ServiceDTO[]> => (await queryServices()).map(toServiceDTO),
  ["services"],
  [TAGS.services, TAGS.prices],
);

export async function getService(slug: string): Promise<ServiceDTO | null> {
  return (await getServices()).find((s) => s.slug === slug) ?? null;
}

export async function getBookableServices(): Promise<ServiceDTO[]> {
  return (await getServices()).filter((s) => s.bookableOnline && s.priceCents !== null);
}

export const getCategories = cached(
  async () =>
    (await db.serviceCategory.findMany({ orderBy: { sort: "asc" } })).map((c) => ({
      slug: c.slug,
      name: c.name,
      blurb: c.blurb,
    })),
  ["categories"],
  [TAGS.services],
);

export const getDoctors = cached(
  async (): Promise<DoctorDTO[]> =>
    (
      await db.doctor.findMany({ where: { showOnSite: true }, orderBy: [{ sort: "asc" }, { name: "asc" }] })
    ).map((d) => ({
      id: d.id,
      slug: d.slug,
      name: d.name,
      title: d.title,
      qualifications: d.qualifications,
      imcNumber: d.imcNumber,
      bio: d.bio,
      expertise: d.expertise,
      yearsExperience: d.yearsExperience,
      photoUrl: d.photoUrl,
      bookableOnline: d.bookableOnline,
      updatedAt: d.updatedAt.toISOString(),
    })),
  ["doctors"],
  [TAGS.doctors],
);

export const getFaqs = cached(
  async () =>
    (await db.faq.findMany({ where: { active: true, locale: "en" }, orderBy: { sort: "asc" } })).map((f) => ({
      id: f.id,
      question: f.question,
      answer: f.answer,
    })),
  ["faqs"],
  [TAGS.faqs],
);

export const getGallery = cached(
  async () =>
    (await db.galleryImage.findMany({ orderBy: { sort: "asc" } })).map((g) => ({
      id: g.id,
      url: g.url,
      caption: g.caption,
    })),
  ["gallery"],
  [TAGS.gallery],
);

const loadContentBlocks = cached(
  async () => {
    const rows = await db.contentBlock.findMany({ where: { locale: "en" } });
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  ["content-blocks"],
  [TAGS.contentAll],
);

export async function getContent<K extends ContentKey>(key: K): Promise<ContentValue<K>> {
  const all = await loadContentBlocks();
  const parsed = CONTENT_SCHEMAS[key].safeParse(all[key]);
  return (parsed.success ? parsed.data : CONTENT_DEFAULTS[key]) as ContentValue<K>;
}

export interface HoursDay {
  weekday: number;
  ranges: [number, number][];
}

/** Public opening hours (WeeklyHours rows with doctorId = null). */
export const getClinicHours = cached(
  async (): Promise<HoursDay[]> => {
    const rows = await db.weeklyHours.findMany({
      where: { doctorId: null },
      orderBy: [{ weekday: "asc" }, { startMin: "asc" }],
    });
    return [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      ranges: rows.filter((r) => r.weekday === weekday).map((r): [number, number] => [r.startMin, r.endMin]),
    }));
  },
  ["clinic-hours"],
  [TAGS.hours],
);

/** Upcoming clinic-wide closures to show on the site. */
export const getPublicClosures = cached(
  async (today: string) =>
    (
      await db.timeOff.findMany({
        where: { doctorId: null, showOnSite: true, endDate: { gte: new Date(`${today}T00:00:00Z`) } },
        orderBy: { startDate: "asc" },
        take: 6,
      })
    ).map((t) => ({
      startDate: dbDateToStr(t.startDate),
      endDate: dbDateToStr(t.endDate),
      // Persona 9: internal closure reasons (e.g. "Dr away") are never shown publicly.
      partial: t.startMin !== null,
    })),
  ["closures"],
  [TAGS.closures],
);

export const getSeoSettings = cached(async () => getSetting("seo"), ["seo"], [TAGS.settings]);

export interface ReviewsView {
  mode: "live" | "link";
  rating?: number;
  count?: number;
  mapsUri?: string;
  reviews?: { author: string; rating: number; relativeTime: string; text: string }[];
  profileUrl: string;
  /** False until the clinic sets a Google Place ID or profile link (then the card is hidden). */
  configured: boolean;
}

/** Google reviews from the server-side cache (no visitor requests to Google). */
export const getReviews = cached(
  async (): Promise<ReviewsView> => {
    const r = await getSetting("reviews");
    const placeId = r.placeId || env().GOOGLE_PLACE_ID || "";
    const profileUrl =
      r.profileUrl ||
      (placeId
        ? `https://www.google.com/maps/place/?q=place_id:${placeId}`
        : "https://www.google.com/maps/search/?api=1&query=Royal+Medics+Clinic+Dublin");
    const fresh = r.fetchedAt && Date.now() - new Date(r.fetchedAt).getTime() < 30 * 86_400_000;
    if (env().GOOGLE_PLACES_API_KEY && r.cache && fresh)
      return {
        mode: "live",
        rating: r.cache.rating,
        count: r.cache.count,
        mapsUri: r.cache.mapsUri,
        reviews: r.cache.reviews,
        profileUrl,
        configured: true,
      };
    return { mode: "link", profileUrl, configured: Boolean(r.profileUrl || placeId) };
  },
  ["reviews"],
  [TAGS.reviews],
);

export function mapsEmbedUrl(l: LocationDTO): string | null {
  const key = env().GOOGLE_MAPS_EMBED_KEY;
  if (!key || addressPending(l)) return null;
  const q = l.googlePlaceId
    ? `place_id:${l.googlePlaceId}`
    : `${l.addressLine2 ?? ""} ${l.town} ${l.eircode}`;
  return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}`;
}

export const ga4Id = () => env().NEXT_PUBLIC_GA4_ID ?? "";
