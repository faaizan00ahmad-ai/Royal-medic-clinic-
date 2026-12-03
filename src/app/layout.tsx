import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { connection } from "next/server";
import "@/styles/globals.css";
import { demoAppUrl, isDemo } from "@/server/infra/demo";

// One self-hosted UI family for headings, body and controls (next/font: no layout shift, no third-party request).
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
  adjustFontFallback: true,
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
    <html lang="en-IE" className={sans.variable}>
      <body>
        {isDemo() ? (
          <div className="testbar demo-banner" role="note">
            Demo – bookings reset periodically, no real appointments. Payments are simulated and no emails are
            sent.
          </div>
        ) : null}
        {children}
      </body>
    </html>
  );
}
