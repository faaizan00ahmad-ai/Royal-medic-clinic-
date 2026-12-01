import type { Metadata } from "next";
import { MinimalShell } from "@/components/site/MinimalShell";

export const metadata: Metadata = {
  title: "Book an appointment",
  description:
    "Book a GP appointment online at Royal Medics, Waterford. See the price, pick a free time and confirm in minutes.",
  alternates: { canonical: "/book" },
};

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return <MinimalShell>{children}</MinimalShell>;
}
