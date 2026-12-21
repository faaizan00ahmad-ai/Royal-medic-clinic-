import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Cancellation policy",
  description:
    "How to change or cancel a Royal Medics appointment online or by phone, notice periods and refunds.",
  alternates: { canonical: "/cancellation-policy" },
};

export default function Page() {
  return <LegalPage k="legal.cancellation" title="Cancellation policy" />;
}
