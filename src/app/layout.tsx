import { DemoBanner } from "@/components/demo/DemoBanner";
import type { Metadata, Viewport } from "next";
import {
  IBM_Plex_Mono,
  Instrument_Serif,
  Manrope,
  Playfair_Display,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { connection } from "next/server";
import "@/styles/globals.css";
import "@/styles/sanctuary.css";
import { demoAppUrl, isDemo } from "@/server/infra/demo";

// One self-hosted UI family for headings, body and controls (next/font: no layout shift, no third-party request).
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
  adjustFontFallback: true,
  // Admin only now (the public site uses the Sanctuary fonts): load when used, never preload.
  preload: false,
});

// Display serif for the homepage tagline and section titles, echoing the ROYAL MEDICS wordmark.
const display = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-display",
  adjustFontFallback: true,
  preload: false,
});

// "Sanctuary" identity (client's chosen direction, Dec 2026): serif headlines, clean UI type, mono labels.
const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-serif",
});
const ui = Manrope({ subsets: ["latin"], display: "swap", variable: "--font-ui" });
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-mono",
});

// CLIENT DEMO: the first request on a cold Vercel instance creates and seeds the embedded database.
export const maxDuration = 60;

const APP_URL = (isDemo() ? demoAppUrl() : process.env.APP_URL) ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Private GP & Specialists Dublin · Royal Medics",
    template: "%s | Royal Medics Dublin",
  },
  description:
    "Private GP and consultant-led care in Dublin from a multidisciplinary medical team. See the price first and book online. Friday and Saturday evening clinics.",
  applicationName: "Royal Medics",
  openGraph: { type: "website", locale: "en_IE", siteName: "Royal Medics Clinic", images: ["/brand/og.png"] },
  formatDetection: { telephone: false },
  // CLIENT DEMO, or a live site before launch (SITE_NOINDEX=true): keep it out of search engines.
  ...(isDemo() || process.env.SITE_NOINDEX === "true" ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#17335b",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // D-15: nonce-based CSP needs per-request rendering (STRICT_PUBLIC_CSP=true, read at build time).
  // CLIENT DEMO: with the embedded database (no DATABASE_URL) pages render per request, because each
  // server instance has its own data. With a hosted database (Neon) pages are cached like production
  // (ISR, revalidate 300s, refreshed at once by the admin's revalidatePath calls), which is much faster.
  if (process.env.STRICT_PUBLIC_CSP === "true" || (isDemo() && !process.env.DATABASE_URL)) await connection();
  return (
    <html
      lang="en-IE"
      className={`${sans.variable} ${display.variable} ${serif.variable} ${ui.variable} ${mono.variable}`}
    >
      <body>
        {/* First Tab stop on every page, before the demo note and any banner. */}
        <a className="skip" href="#main">
          Skip to content
        </a>
        {isDemo() ? <DemoBanner /> : null}
        {children}
      </body>
    </html>
  );
}
