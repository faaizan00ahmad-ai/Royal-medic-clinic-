import type { SectionDef } from "@/lib/schemas/questionnaire";
import type { BookingSubmitInput } from "@/lib/schemas/booking";

declare const __SITE__: string;

/** The website the app books through (its /api/app/* routes). */
export const SITE = __SITE__;

// In the app, fetch() is native HTTP (CapacitorHttp): call the site directly.
// In a browser preview, Vite proxies /api to the site.
const isNative = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  ?.isNativePlatform?.();
const base = isNative ? SITE : "";

export interface Service {
  slug: string;
  name: string;
  category: string | null;
  summary: string;
  highlights: string[];
  durationMin: number;
  priceCents: number;
  priceText: string | null;
  paymentMode: "ONLINE_ONLY" | "CLINIC_ONLY" | "BOTH";
  eligibilityNote: string | null;
  preVisit: string | null;
}

export interface Package {
  slug: string;
  group: string;
  name: string;
  tagline: string;
  duration: string;
  price: string;
  variants: { label: string; price: string }[];
  summary: string;
  intro: string[];
  included: { title?: string; items: string[] }[];
  tier: "Basic" | "Classic" | "Gold" | null;
  popular: boolean;
}

export interface Catalogue {
  demo: boolean;
  onlinePayments: boolean;
  clinic: {
    name: string;
    address: string | null;
    town: string;
    phones: string[];
    email: string;
    directionsUrl: string | null;
    accessibility: string;
    hours: { weekday: number; ranges: [number, number][] }[];
    closures: { startDate: string; endDate: string; partial: boolean }[];
  };
  categories: { slug: string; name: string; blurb: string | null }[];
  services: Service[];
  packageGroups: { key: string; name: string; blurb: string }[];
  packages: Package[];
}

export interface Availability {
  days: { date: string; count: number; open: boolean }[];
  slots: Record<string, { t: string; start: string; doctors: string[] }[]>;
}

export interface Hold {
  token: string;
  expiresAt: string;
  startsAt: string;
  doctorName: string;
  serviceSlug: string;
}

export interface Questionnaire {
  versionId: string;
  key: string;
  title: string;
  sections: SectionDef[];
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

const OFFLINE = "No internet connection. Check your Wi-Fi or mobile data and try again.";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("OFFLINE", OFFLINE);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* not JSON */
  }
  const j = json as { ok?: boolean; data?: T; error?: string; message?: string; fields?: Record<string, string> };
  if (j && j.ok === false) throw new ApiError(j.error ?? "UNKNOWN", j.message ?? "Something went wrong.", j.fields);
  if (!res.ok) throw new ApiError(j?.error ?? "UNKNOWN", j?.message ?? "Something went wrong. Please try again.");
  return (j && j.ok === true ? j.data : json) as T;
}

const CACHE_KEY = "rm.catalogue";

/** The catalogue, with the last copy kept on the phone for when it is offline. */
export async function loadCatalogue(): Promise<{ data: Catalogue; offline: boolean }> {
  try {
    const data = await call<Catalogue>("GET", "/api/app/catalogue");
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    return { data, offline: false };
  } catch (e) {
    const cached = localStorage.getItem(CACHE_KEY);
    if (cached) return { data: JSON.parse(cached) as Catalogue, offline: true };
    throw e;
  }
}

export const getAvailability = (service: string, from: string, days = 14) =>
  call<Availability>("GET", `/api/availability?service=${encodeURIComponent(service)}&from=${from}&days=${days}`);

export const holdTime = (serviceSlug: string, start: string, previousToken?: string) =>
  call<Hold>("POST", "/api/app/hold", { serviceSlug, doctorId: "any", start, previousToken });

export const extendHold = (token: string) => call<{ expiresAt: string }>("PATCH", "/api/app/hold", { token });

export const releaseHold = (token: string) => call<null>("DELETE", "/api/app/hold", { token }).catch(() => null);

export const getQuestions = (token: string) =>
  call<{ questionnaires: Questionnaire[] }>("POST", "/api/app/questions", { token });

export type BookResult = { kind: "confirmed"; manageUrl: string } | { kind: "checkout"; url: string };

export const book = (holdToken: string, input: Omit<BookingSubmitInput, "useKnown" | "againToken" | "remember">) =>
  call<BookResult>("POST", "/api/app/book", { holdToken, ...input });
