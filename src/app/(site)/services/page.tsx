import type { Metadata } from "next";
import { Catalogue, type CatItem, type CatRail } from "@/components/site/Catalogue";
import { getCategories, getServices } from "@/server/domain/content";
import { priceLabel } from "@/lib/format";
import Link from "next/link";
import { OLD_PACKAGE_REDIRECTS } from "@/content/packages";
import { ScrollPath } from "@/components/motion/ScrollPath";
import { Fragment } from "react";

export const revalidate = 300;
export const metadata: Metadata = {
  title: "Services",
  description:
    "GP consultations, urgent care, screening, women's and men's health, blood tests and more at Royal Medics, Barronstrand Street, Waterford.",
  alternates: { canonical: "/services" },
};

const STEPS = [
  ["Book online", "Use our booking page or call us to choose a convenient date and time."],
  ["Arrive and check in", "Arrive 5 to 10 minutes early with your ID and any relevant documents."],
  ["Consultation", "The doctor listens, examines and gives clear guidance. Approximately 15 to 20 minutes."],
  ["Treatment plan", "Leave with a clear plan: prescriptions, referrals or follow-up as needed."],
] as const;

export default async function ServicesPage() {
  const [all, categories] = await Promise.all([getServices(), getCategories()]);
  // The old prototype packages now live on /packages.
  const services = all.filter((s) => !(s.slug in OLD_PACKAGE_REDIRECTS));
  const rails: CatRail[] = [
    { key: "book", title: "Book online", sub: "Pick a free time in a few taps", tag: "Book online" },
    ...categories
      .filter((c) => services.some((s) => s.categorySlug === c.slug && !s.bookableOnline))
      .map((c) => ({ key: c.slug, title: c.name, sub: c.blurb, tag: c.name })),
  ];
  const items: CatItem[] = services.map((s) => ({
    slug: s.slug,
    name: s.name,
    meta: s.bookableOnline
      ? `${s.durationMin} min · ${s.channels.includes("PHONE") && !s.channels.includes("IN_PERSON") ? "Phone" : "In-person"}`
      : (s.categoryName ?? ""),
    text: s.shortDescription,
    price: s.priceText || s.priceCents !== null ? priceLabel(s) : "",
    bookable: s.bookableOnline,
    rail: s.bookableOnline ? "book" : (s.categorySlug ?? "care"),
    highlights: s.highlights,
    imageUrl: s.imageUrl,
  }));
  return (
    <section className="sec">
      <p className="eyebrow">What we offer</p>
      <h1>Services</h1>
      <p className="lead">Pick a category or search. Tap a card for details, or book in a few taps.</p>
      <p className="pk-banner">
        <span>
          <b>Looking for a health check, heart test or treatment?</b> See our packages, with full details and
          prices.
        </span>
        <Link className="btn sm" href="/packages">
          View packages
        </Link>
      </p>
      <section className="railsec" aria-labelledby="exp-t">
        <ScrollPath
          kind="cube"
          label="What to expect on your first visit"
          head={
            <div className="railhead">
              <h2 id="exp-t">
                What to expect on your <em>first visit</em>
              </h2>
            </div>
          }
        >
          {STEPS.map(([t, d], i) => (
            <Fragment key={t}>
              <p className="sp-num">Step {i + 1}</p>
              <h3>{t}</h3>
              <p>{d}</p>
            </Fragment>
          ))}
        </ScrollPath>
      </section>
      <Catalogue rails={rails} items={items} />
    </section>
  );
}
