import type { Metadata } from "next";
import { PriceList, type PriceRow } from "@/components/site/PriceList";
import { getServices } from "@/server/domain/content";
import { priceLabel } from "@/lib/format";
import { GROUPS, PACKAGES, groupOf } from "@/content/packages";
import Link from "next/link";

export const revalidate = 300;
export const metadata: Metadata = {
  title: { absolute: "Prices · GP, Consultants & Tests · Royal Medics Dublin" },
  description:
    "Clear prices for every service before you book: GP consultation, blood tests, medicals and screening packages. Pay online or at the clinic.",
  alternates: { canonical: "/prices" },
};

export default async function PricesPage() {
  const services = (await getServices()).filter(
    // Packages come from the package pages (client's list, Dec 2026), not the old prototype items.
    (s) => s.showOnPrices && (s.priceCents !== null || s.priceText) && s.categorySlug !== "packages",
  );
  const group = (s: (typeof services)[number]) => (s.bookableOnline ? "Book online" : "Other services");
  const rows: PriceRow[] = services.map((s) => ({
    slug: s.slug,
    name: s.name,
    detail: s.shortDescription,
    duration: `${s.durationMin} min`,
    price: priceLabel(s),
    bookable: s.bookableOnline,
    group: group(s),
  }));
  for (const p of PACKAGES)
    rows.push({
      slug: p.slug,
      name: p.name,
      detail: p.summary,
      duration: p.duration,
      price: p.price,
      bookable: false,
      group: groupOf(p.group).name,
      href: `/packages/${p.slug}`,
    });
  return (
    <section className="sec">
      <p className="eyebrow">Transparent pricing</p>
      <h1>Prices</h1>
      <p className="lead">
        Clear fees, no hidden costs. Search the list or tap Book. Weekend appointments have their own rate,
        shown below.
      </p>
      <p className="note" style={{ marginTop: 14 }}>
        <b>Medical card or GP visit card?</b> Please phone the clinic before booking so we can confirm the
        correct fee. You are never charged online. <b>Private health insurance:</b> many plans refund part of
        GP visits; ask for a receipt for your insurer.
      </p>
      <p className="pk-banner">
        <span>
          <b>Health check packages and treatments.</b> Full details of every package, side by side.
        </span>
        <Link className="btn sm" href="/packages">
          View packages
        </Link>
      </p>
      <PriceList rows={rows} groups={["Book online", "Other services", ...GROUPS.map((g) => g.name)]} />
    </section>
  );
}
