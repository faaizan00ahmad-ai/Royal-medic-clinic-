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
});

// Display serif for the homepage tagline and section titles, echoing the ROYAL MEDICS wordmark.
const display = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-display",
  adjustFontFallback: true,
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
    default: "GP Waterford City Centre · Evening Clinics · Royal Medics",
    template: "%s | Royal Medics Waterford",
  },
  description:
    "Private GP on Barronstrand Street, Waterford. Book online and see the price first. Friday and Saturday evening clinics until 10pm.",
  applicationName: "Royal Medics",
  openGraph: { type: "website", locale: "en_IE", siteName: "Royal Medics Clinic", images: ["/brand/og.png"] },
  formatDetection: { telephone: false },
  // CLIENT DEMO: keep the demo out of search engines.
  ...(isDemo() ? { robots: { index: false, follow: false } } : {}),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#17335b",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // D-15: nonce-based CSP needs per-request rendering (STRICT_PUBLIC_CSP=true, read at build time).
  // CLIENT DEMO: pages render per request from the live embedded database (never from build-time data).
  if (process.env.STRICT_PUBLIC_CSP === "true" || isDemo()) await connection();
  return (
    <html
      lang="en-IE"
      className={`${sans.variable} ${display.variable} ${serif.variable} ${ui.variable} ${mono.variable}`}
    >
      <body>
        {isDemo() ? <DemoBanner /> : null}
        {children}
      </body>
    </html>
  );
}
