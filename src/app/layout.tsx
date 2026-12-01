import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { connection } from "next/server";
import "@/styles/globals.css";

// One self-hosted UI family for headings, body and controls (next/font: no layout shift, no third-party request).
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-sans",
  adjustFontFallback: true,
});

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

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
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#17335b",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // D-15: nonce-based CSP needs per-request rendering (STRICT_PUBLIC_CSP=true, read at build time).
  if (process.env.STRICT_PUBLIC_CSP === "true") await connection();
  return (
    <html lang="en-IE" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
