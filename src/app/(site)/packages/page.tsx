import type { Metadata } from "next";
import Link from "next/link";
import { PackageCard, Tick } from "@/components/packages/PackageCard";
import { GROUPS, TIER_COMPARE, TIERS, inGroup } from "@/content/packages";
import { PHOTOS, pxImg } from "@/lib/photos";
import { PackageCarousel } from "@/components/motion/PackageCarousel";
import { ScrollPath } from "@/components/motion/ScrollPath";
import { Fragment } from "react";

const HOW = [
  ["Choose", "Pick a package, or ask us which one suits you best."],
  ["Book", "Send us a request or call, and we confirm a time that suits you."],
  ["Your visit", "Your tests and examination, in a calm and private setting."],
  ["Your results", "A doctor explains every result and agrees your next steps."],
] as const;

export const metadata: Metadata = {
  title: "Health check packages and treatments",
  description:
    "Health check packages, women's and men's screening, heart tests, skin assessment, STI screening, minor injuries and IV therapy at Royal Medics. Clear prices, explained by a doctor.",
  alternates: { canonical: "/packages" },
};

export default function PackagesPage() {
  const others = GROUPS.filter((g) => g.key !== "checks");
  return (
    <div className="pk">
      <section className="sec pk-hero">
        <p className="eyebrow">Packages and treatments</p>
        <h1>
          Everything you need, <em>under one roof.</em>
        </h1>
        <p className="lead">
          Health checks, screening, specialist tests and treatments, each with a clear price and results
          explained by a doctor. Choose a package to see exactly what is included.
        </p>
        <nav className="pk-jump" aria-label="Package groups">
          {GROUPS.map((g) => (
            <a key={g.key} href={`#${g.key}`}>
              {g.name}
            </a>
          ))}
        </nav>
      </section>

      <section className="pk-sec pk-path" aria-labelledby="how-t">
        <ScrollPath
          kind="orb"
          label="How it works"
          head={
            <>
              <p className="eyebrow">Four simple steps</p>
              <h2 id="how-t">
                How it <em>works</em>
              </h2>
            </>
          }
        >
          {HOW.map(([t, d], i) => (
            <Fragment key={t}>
              <p className="sp-num">Step {i + 1}</p>
              <h3>{t}</h3>
              <p>{d}</p>
            </Fragment>
          ))}
        </ScrollPath>
      </section>

      <PackageCarousel />

      <section className="pk-sec" id="checks" aria-labelledby="checks-t">
        <div className="pk-head">
          <p className="eyebrow">Health check packages</p>
          <h2 id="checks-t">Choose the right level of detail</h2>
          <p className="lead">
            Every package includes a full examination and a results review with a doctor.
          </p>
        </div>
        <ul className="pk-grid tiers">
          {TIERS.map((p) => (
            <PackageCard key={p.slug} p={p} />
          ))}
        </ul>
        <div
          className="pk-compare card"
          role="region"
          aria-label="Compare health check packages"
          tabIndex={0}
        >
          <table>
            <caption className="sr-only">What each health check package includes</caption>
            <thead>
              <tr>
                <th scope="col">Included</th>
                {TIERS.map((t) => (
                  <th scope="col" key={t.slug}>
                    {t.tier}
                    <small>{t.price}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIER_COMPARE.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {[r.basic, r.classic, r.gold].map((v, i) => (
                    <td key={i}>
                      {v ? (
                        <span className="yes">
                          <Tick />
                          <span className="sr-only">Included</span>
                        </span>
                      ) : (
                        <span className="no" aria-label="Not included">
                          –
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {others.map((g, i) => (
        <section
          className={`pk-sec pk-group${i % 2 ? " flip" : ""}`}
          id={g.key}
          key={g.key}
          aria-labelledby={`${g.key}-t`}
        >
          <div className="pk-ghead">
            <figure className="sx-pic">
              {/* eslint-disable-next-line @next/next/no-img-element -- stock placeholder until the clinic's photo shoot */}
              <img {...pxImg(PHOTOS[g.photo], "(max-width: 900px) 100vw, 40vw")} alt="" loading="lazy" />
            </figure>
            <div>
              <p className="eyebrow">
                {inGroup(g.key).length > 1 ? `${inGroup(g.key).length} options` : "Service"}
              </p>
              <h2 id={`${g.key}-t`}>{g.name}</h2>
              <p className="lead">{g.blurb}</p>
            </div>
          </div>
          <ul className="pk-grid">
            {inGroup(g.key).map((p) => (
              <PackageCard key={p.slug} p={p} />
            ))}
          </ul>
        </section>
      ))}

      <section className="pk-sec pk-ctasec" aria-label="Get started">
        <div className="pk-cta">
          <Link className="btn" href="/contact">
            Ask which package is right for me
          </Link>
          <Link className="btn ghost" href="/prices">
            See all prices
          </Link>
        </div>
      </section>
    </div>
  );
}
