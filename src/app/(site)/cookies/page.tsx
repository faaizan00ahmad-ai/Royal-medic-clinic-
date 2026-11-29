import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Cookie policy",
  description: "Which cookies the Royal Medics website uses and how to change your choice.",
  alternates: { canonical: "/cookies" },
};

export default function Page() {
  return <LegalPage k="legal.cookies" title="Cookie policy" />;
}
