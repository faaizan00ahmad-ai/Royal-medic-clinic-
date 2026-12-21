import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Accessibility",
  description:
    "Getting to Royal Medics Clinic in Dublin (access and help on arrival) and using this website with a keyboard or screen reader.",
  alternates: { canonical: "/accessibility" },
};

export default function Page() {
  return <LegalPage k="legal.accessibility" title="Accessibility" />;
}
