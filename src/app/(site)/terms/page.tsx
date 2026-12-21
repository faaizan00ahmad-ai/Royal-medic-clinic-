import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Terms of use and booking",
  description:
    "Terms for using the Royal Medics website and booking GP and specialist appointments at our Waterford clinic.",
  alternates: { canonical: "/terms" },
};

export default function Page() {
  return <LegalPage k="legal.terms" title="Terms of use and booking" />;
}
