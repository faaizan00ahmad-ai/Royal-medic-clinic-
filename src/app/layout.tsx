import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";

const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "GP Waterford City Centre · Evening Clinics Fri & Sat · Royal Medics",
    template: "%s | Royal Medics GP Clinic, Waterford",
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IE">
      <body>{children}</body>
    </html>
  );
}
