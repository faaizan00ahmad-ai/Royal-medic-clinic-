import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { ScrollPath } from "@/components/motion/ScrollPath";
import { VISIT_STEPS } from "@/content/visit";
import { notFound, permanentRedirect } from "next/navigation";
import { OLD_PACKAGE_REDIRECTS } from "@/content/packages";
import { JsonLd } from "@/components/site/JsonLd";
import { Markdown } from "@/components/site/Markdown";
import { ServiceImage } from "@/components/site/ServiceImage";
import { breadcrumbJsonLd, faqJsonLd, serviceJsonLd } from "@/components/site/seo";
import { getLocation, getService, getServices } from "@/server/domain/content";
import { priceLabel, telHref } from "@/lib/format";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return (await getServices()).map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = await getService((await params).slug);
  if (!s) return { title: "Service not found" };
  const price = s.priceText || s.priceCents !== null ? `, ${priceLabel(s)}` : "";
  return {
    // D-16: keep titles within 60 characters.
    title: {
      absolute:
        [
          s.seoTitle,
          `${s.name} Waterford · Royal Medics`,
          `${s.name} | Royal Medics`,
          s.name.slice(0, 60),
        ].find((t): t is string => !!t && t.length <= 60) ?? s.name.slice(0, 60),
    },
    description:
      s.seoDescription ||
      `${s.shortDescription} ${s.durationMin} min${price}. ${s.bookableOnline ? "Book online" : "Contact us"} at our Barronstrand Street clinic, Waterford.`.slice(
        0,
        160,
      ),
    alternates: { canonical: `/services/${s.slug}` },
  };
}

export default async function ServicePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const moved = OLD_PACKAGE_REDIRECTS[slug];
  if (moved) permanentRedirect(moved);
  const [s, all, location] = await Promise.all([getService(slug), getServices(), getLocation()]);
  if (!s) notFound();
  const related = all
    .filter((x) => x.slug !== s.slug && x.categorySlug === s.categorySlug && x.categorySlug !== "care")
    .slice(0, 4);
  const phone = location.phones[0] ?? "";
  const cta = s.bookableOnline ? (
    <Link className="btn" href={`/book?service=${s.slug}`}>
      Book {s.name}
    </Link>
  ) : (
    <>
      <a className="btn" href={telHref(phone)}>
        Call {phone} to book
      </a>
      <Link className="btn ghost" href="/contact">
        Send a message
      </Link>
    </>
  );

  return (
    <article className="sec">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Home</Link>
          </li>
          <li>
            <Link href="/services">Services</Link>
          </li>
          <li aria-current="page">{s.name}</li>
        </ol>
      </nav>
      <div className="dash2" style={{ alignItems: "start" }}>
        <div className="col">
          <p className="eyebrow">{s.categoryName ?? "Service"}</p>
          <h1>{s.h1 || `${s.name} in Waterford`}</h1>
          <p className="lead">{s.shortDescription}</p>
          <p className="small" style={{ margin: "12px 0" }}>
            {s.priceText || s.priceCents !== null ? (
              <span className="price" style={{ fontSize: "1.3rem" }}>
                {priceLabel(s)}
              </span>
            ) : null}
            {" · "}
            {s.durationMin} min · <Link href={`/prices#${s.slug}`}>See all prices</Link>
          </p>
          {s.eligibilityNote ? <p className="alert">{s.eligibilityNote}</p> : null}
          <div className="row">{cta}</div>
          {s.body ? (
            <div className="card" style={{ marginTop: 18 }}>
              <Markdown md={s.body} />
            </div>
          ) : null}
          {s.preVisitInstructions ? (
            <div className="note" style={{ marginTop: 14 }}>
              <b>Before your appointment:</b> {s.preVisitInstructions}
            </div>
          ) : null}
        </div>
        <div className="col">
          <div className="heroimg" style={{ position: "relative", height: 220 }}>
            <ServiceImage
              slug={s.slug}
              imageUrl={s.imageUrl}
              sizes="(max-width: 860px) 100vw, 560px"
              priority
            />
          </div>
          {s.highlights.length ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>At a glance</h2>
              <ul className="ticks">
                {s.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {s.faqs.length ? (
            <div>
              <h2 style={{ fontSize: "1.05rem", margin: "4px 0 10px" }}>Questions about {s.name}</h2>
              {s.faqs.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          ) : null}
          {related.length ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Related services</h2>
              {related.map((r) => (
                <Link key={r.slug} className="li" href={`/services/${r.slug}`}>
                  <span>
                    <b>{r.name}</b>
                    <small>{r.shortDescription.slice(0, 70)}</small>
                  </span>
                  <span className="r">{r.priceText || r.priceCents !== null ? priceLabel(r) : ""}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {/* 3D cube scroll path: the visit, step by step (same steps as the Services page). */}
      <section className="railsec" aria-labelledby="visit-t">
        <ScrollPath
          kind="cube"
          label={`Your ${s.name} visit, step by step`}
          head={
            <div className="railhead">
              <h2 id="visit-t">
                Your visit, <em>step by step</em>
              </h2>
            </div>
          }
        >
          {VISIT_STEPS.map(([t, d], i) => (
            <Fragment key={t}>
              <p className="sp-num">Step {i + 1}</p>
              <h3>{t}</h3>
              <p>
                {t === "Consultation"
                  ? `The doctor listens, examines and gives clear guidance. About ${s.durationMin} minutes.`
                  : d}
              </p>
            </Fragment>
          ))}
        </ScrollPath>
      </section>
      <div className="row" style={{ marginTop: 20 }}>
        {cta}
      </div>
      <p className="alert red" style={{ marginTop: 18 }}>
        <b>Not for emergencies.</b> For severe chest pain, severe breathlessness, stroke signs or heavy
        bleeding call 112 or 999.
      </p>
      <JsonLd data={serviceJsonLd(s)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Services", path: "/services" },
          { name: s.name, path: `/services/${s.slug}` },
        ])}
      />
      {s.faqs.length ? <JsonLd data={faqJsonLd(s.faqs)} /> : null}
    </article>
  );
}
