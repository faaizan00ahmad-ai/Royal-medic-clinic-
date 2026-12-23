import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { ScrollPath } from "@/components/motion/ScrollPath";
import { notFound } from "next/navigation";
import { PackageCard, Tick } from "@/components/packages/PackageCard";
import { Icon } from "@/components/ui/Icon";
import { PACKAGES, groupOf, pkg, type Pkg } from "@/content/packages";
import { PHOTOS, pxImg } from "@/lib/photos";
import { getLocation } from "@/server/domain/content";
import { telHref } from "@/lib/format";

export const revalidate = 300;

export function generateStaticParams() {
  return PACKAGES.map((p) => ({ slug: p.slug }));
}

/** Search results show about 160 characters: cut longer text at a word and end it cleanly. */
function metaDescription(text: string): string {
  if (text.length <= 160) return text;
  return `${text
    .slice(0, 157)
    .replace(/\s+\S*$/, "")
    .replace(/[,;:.]$/, "")}…`;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = pkg((await params).slug);
  if (!p) return {};
  return {
    title: `${p.name} · ${p.price}`,
    description: metaDescription(`${p.tagline} ${p.summary}`),
    alternates: { canonical: `/packages/${p.slug}` },
  };
}

export default async function PackagePage({ params }: { params: Promise<{ slug: string }> }) {
  const p = pkg((await params).slug);
  if (!p) notFound();
  const g = groupOf(p.group);
  const location = await getLocation();
  const phone = location.phones[0] ?? "";
  const related = (p.related ?? []).map(pkg).filter((x): x is Pkg => !!x);
  const bookHref = `/contact?package=${p.slug}#message`;
  // Packages are booked by request (the clinic phones back), so every button says so in the same words.
  const noun = g.key === "iv" || g.key === "injuries" ? "treatment" : "package";

  return (
    <article className="pk pk-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/packages">Packages</Link> <span aria-hidden="true">/</span>{" "}
        <Link href={`/packages#${g.key}`}>{g.name}</Link>
      </nav>

      <header className="pk-phero">
        <div className="pk-pcopy">
          <p className="eyebrow">{p.tier ? `${p.tier} package` : g.name}</p>
          <h1>{p.name}</h1>
          <p className="pk-tag">{p.tagline}</p>
          <ul className="pk-facts" aria-label="At a glance">
            <li>
              <span>Price</span>
              <b>{p.price}</b>
            </li>
            <li>
              <span>Time</span>
              <b>{p.duration}</b>
            </li>
          </ul>
          <div className="pk-ctas">
            <Link className="btn" href={bookHref}>
              Request this {noun}
            </Link>
            {phone ? (
              <a className="btn ghost" href={telHref(phone)}>
                <Icon name="phone" /> Call {phone}
              </a>
            ) : null}
          </div>
        </div>
        <figure className="sx-pic pk-photo">
          {/* eslint-disable-next-line @next/next/no-img-element -- stock placeholder until the clinic's photo shoot */}
          <img {...pxImg(PHOTOS[p.photo ?? g.photo], "(max-width: 900px) 100vw, 45vw")} alt="" />
        </figure>
      </header>

      <div className="pk-body">
        <div className="pk-main">
          <section aria-labelledby="about-t">
            <h2 id="about-t">About this {g.key === "iv" ? "treatment" : "package"}</h2>
            {p.intro.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </section>

          <section aria-labelledby="steps-t">
            <ScrollPath
              kind={g.key === "heart" ? "ecg" : g.key === "checks" || g.key === "screening" ? "orb" : "cube"}
              label="What happens"
              head={<h2 id="steps-t">What happens</h2>}
            >
              {p.steps.map((s, i) => (
                <Fragment key={s.t}>
                  <p className="sp-num">Step {i + 1}</p>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                </Fragment>
              ))}
            </ScrollPath>
          </section>

          {p.variants ? (
            <section aria-labelledby="opt-t">
              <h2 id="opt-t">Options and prices</h2>
              <ul className="pk-variants">
                {p.variants.map((v) => (
                  <li key={v.label}>
                    <span>{v.label}</span>
                    <b>{v.price}</b>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="inc-t">
            <h2 id="inc-t">What&rsquo;s included</h2>
            <div className="pk-inc">
              {p.included.map((blk, i) => (
                <div className="card" key={i}>
                  {blk.title ? <h3>{blk.title}</h3> : null}
                  <ul className="pk-ticks">
                    {blk.items.map((it) => (
                      <li key={it}>
                        <Tick />
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="who-t">
            <h2 id="who-t">Who it&rsquo;s for</h2>
            <ul className="pk-who">
              {p.whoFor.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </section>

          {p.results ? (
            <section aria-labelledby="res-t">
              <h2 id="res-t">Your results</h2>
              <p>{p.results}</p>
            </section>
          ) : null}

          {p.prepare?.length ? (
            <section aria-labelledby="prep-t">
              <h2 id="prep-t">How to prepare</h2>
              <ul className="pk-list">
                {p.prepare.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {p.addOns?.length ? (
            <section aria-labelledby="add-t">
              <h2 id="add-t">Optional add-ons</h2>
              <ul className="pk-variants">
                {p.addOns.map((a) => (
                  <li key={a.label}>
                    <span>{a.label}</span>
                    <b>{a.price}</b>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {p.notes?.length ? (
            <section aria-labelledby="note-t" className="pk-notes">
              <h2 id="note-t">Good to know</h2>
              <ul className="pk-list">
                {p.notes.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {p.faqs?.length ? (
            <section aria-labelledby="faq-t">
              <h2 id="faq-t">Questions</h2>
              <div className="sx-faq one">
                {p.faqs.map((f) => (
                  <details key={f.q}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="pk-side" aria-label={`Request this ${noun}`}>
          <div className="card">
            <p className="eyebrow">{p.name}</p>
            <p className="pk-price">{p.price}</p>
            <p className="mut small">{p.duration}</p>
            <Link className="btn" href={bookHref}>
              Request this {noun}
            </Link>
            <p className="mut small" style={{ margin: 0 }}>
              Send a request and we will phone you to arrange a time.
            </p>
            {phone ? (
              <a className="btn ghost" href={telHref(phone)}>
                Call {phone}
              </a>
            ) : null}
            <Link className="small" href="/packages">
              Compare all packages
            </Link>
          </div>
          <p className="pk-sos">
            <b>Not for emergencies.</b> In an emergency call 112 or 999.
          </p>
        </aside>
      </div>

      {related.length ? (
        <section className="pk-sec pk-related" aria-labelledby="rel-t">
          <h2 id="rel-t">You may also consider</h2>
          <ul className="pk-grid">
            {related.map((r) => (
              <PackageCard key={r.slug} p={r} />
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
