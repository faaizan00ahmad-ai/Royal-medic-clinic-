import type { Metadata } from "next";
import { Cormorant_Garamond, IBM_Plex_Mono, Instrument_Serif, Manrope } from "next/font/google";
import "./concepts.css";
import { Motion } from "./Motion";

// Design concepts for client approval only: four homepage directions, not linked from the site.
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--f-cormorant",
  display: "swap",
});
const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--f-instrument",
  display: "swap",
});
const manrope = Manrope({ subsets: ["latin"], variable: "--f-manrope", display: "swap" });
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--f-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Homepage concepts", template: "%s · Homepage concept" },
  robots: { index: false, follow: false },
};

export default function ConceptsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`cx ${cormorant.variable} ${instrument.variable} ${manrope.variable} ${mono.variable}`}>
      {children}
      <Motion />
    </div>
  );
}
