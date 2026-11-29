import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Accessibility",
  description: "Getting to Royal Medics Clinic and using this website.",
  alternates: { canonical: "/accessibility" },
};

export default function Page() {
  return <LegalPage k="legal.accessibility" title="Accessibility" />;
}
