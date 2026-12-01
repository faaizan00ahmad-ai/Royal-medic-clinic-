import type { Metadata } from "next";
import { PriceList, type PriceRow } from "@/components/site/PriceList";
import { getServices } from "@/server/domain/content";
import { priceLabel } from "@/lib/format";

export const revalidate = 300;
export const metadata: Metadata = {
  title: { absolute: "GP Prices Waterford · Consultation, Bloods, Medicals · Royal Medics" },
  description:
    "Clear prices for every service before you book: GP consultation, blood tests, medicals and screening packages. Pay online or at the clinic.",
  alternates: { canonical: "/prices" },
};

export default async function PricesPage() {
  const services = (await getServices()).filter(
    (s) => s.showOnPrices && (s.priceCents !== null || s.priceText),
  );
  const group = (s: (typeof services)[number]) =>
    s.bookableOnline
      ? "Book online"
      : s.categorySlug === "packages"
        ? "Screening packages"
        : "Other services";
  const rows: PriceRow[] = services.map((s) => ({
    slug: s.slug,
    name: s.name,
    detail: s.bookableOnline ? `${s.durationMin} min · ${s.shortDescription}` : s.shortDescription,
    price: priceLabel(s),
    bookable: s.bookableOnline,
    group: group(s),
  }));
  return (
    <section className="sec">
      <p className="eyebrow">Transparent pricing</p>
      <h1>Prices</h1>
      <p className="lead">
        Clear fees, no hidden costs. Search the list or tap Book. Evening appointments are the same price.
      </p>
      <p className="note" style={{ marginTop: 14 }}>
        <b>Medical card or GP visit card?</b> Please phone the clinic before booking so we can confirm the
        correct fee. You are never charged online. <b>Private health insurance:</b> many plans refund part of
        GP visits; ask for a receipt for your insurer.
      </p>
      <PriceList rows={rows} groups={["Book online", "Other services", "Screening packages"]} />
    </section>
  );
}
