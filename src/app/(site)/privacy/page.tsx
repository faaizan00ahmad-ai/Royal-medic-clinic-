import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Privacy notice",
  description: "How Royal Medics Clinic collects, uses and protects your personal and health information.",
  alternates: { canonical: "/privacy" },
};

export default function Page() {
  return <LegalPage k="legal.privacy" title="Privacy notice" />;
}
