import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { JsonLd } from "@/components/site/JsonLd";
import { Markdown } from "@/components/site/Markdown";
import { physicianJsonLd } from "@/components/site/seo";
import { getContent, getDoctors, getGallery } from "@/server/domain/content";
import { initials } from "@/lib/format";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const d = (await getDoctors())[0];
  return {
    title: {
      absolute: d
        ? `${d.name}, GP Waterford · MRCGP MICGP · Royal Medics`
        : "About Royal Medics, GP Waterford",
    },
    description: d
      ? `Meet ${d.name}, GP${d.imcNumber ? ` (Medical Council reg. no. ${d.imcNumber})` : ""}. ${d.qualifications}. Royal Medics Clinic, Barronstrand Street, Waterford.`
      : "About Royal Medics Clinic, Barronstrand Street, Waterford.",
    alternates: { canonical: "/about" },
  };
}

export default async function AboutPage() {
  const [doctors, story, quals, memberships, soon, gallery] = await Promise.all([
    getDoctors(),
    getContent("about.story"),
    getContent("about.quals"),
    getContent("about.memberships"),
    getContent("doctors.soon"),
    getGallery(),
  ]);
  return (
    <section className="sec">
      <p className="eyebrow">Our story</p>
      <h1>About Royal Medics</h1>
      <p className="lead">
        A dedicated general practice in Waterford city, committed to compassionate, evidence-based medicine
        for every patient.
      </p>

      <div className="dash2" style={{ marginTop: 20 }}>
        <div className="col">
          {doctors.map((d) => (
            <div className="card doc" key={d.id} id={d.slug}>
              {d.photoUrl ? (
                <Image className="dphoto" src={d.photoUrl} alt={d.name} width={96} height={96} />
              ) : (
                <div className="avatar big" aria-hidden="true">
                  {initials(d.name)}
                </div>
              )}
              <div>
                <p className="eyebrow">{d.title}</p>
                <h2 style={{ margin: "2px 0 4px" }}>{d.name}</h2>
                <p className="small mut" style={{ margin: "0 0 4px" }}>
                  {d.qualifications}
                </p>
                <p className="small" style={{ margin: "0 0 10px" }}>
                  {d.imcNumber
                    ? `Medical Council registration no. ${d.imcNumber}`
                    : "Medical Council registration number: to be confirmed"}
                </p>
                <p className="mut">{d.bio}</p>
                {d.expertise.length ? (
                  <>
                    <p className="small" style={{ margin: "0 0 6px" }}>
                      <b>Areas of interest</b>
                    </p>
                    <div className="tags">
                      {d.expertise.map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                  </>
                ) : null}
                <p style={{ margin: "16px 0 0" }}>
                  {d.yearsExperience ? (
                    <span className="stat">
                      <b style={{ display: "inline", fontSize: "1.4rem" }}>{d.yearsExperience}+</b> years
                      experience{" "}
                    </span>
                  ) : null}
                  {d.bookableOnline ? (
                    <Link className="btn sm" href="/book">
                      Book
                    </Link>
                  ) : null}
                </p>
              </div>
              <JsonLd data={physicianJsonLd(d)} />
            </div>
          ))}
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>A clinic that truly listens</h2>
            <Markdown md={story.markdown} className="prose mut" />
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Qualifications</h2>
            {quals.map((q, i) => (
              <div
                className="li"
                style={{ cursor: "default", marginBottom: i === quals.length - 1 ? 0 : undefined }}
                key={q.title}
              >
                <span className="ico">{q.abbr}</span>
                <span>
                  <b>{q.title}</b>
                  <small>{q.detail}</small>
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>An approach centred on you</h2>
            <p className="mut small">
              The best healthcare begins with truly listening to the patient. We focus on preventative care
              and holistic wellness, addressing not just symptoms but the lifestyle and circumstances that
              shape each patient&apos;s health.
            </p>
            {(
              [
                ["user", "Listen first", "We start by understanding the whole person"],
                ["pulse", "Prevent, not just treat", "Proactive screening and lifestyle guidance"],
                ["home", "Family-centred care", "All ages, with continuity and trust"],
              ] as const
            ).map(([icon, t, d], i) => (
              <div
                className="li"
                style={{ cursor: "default", marginBottom: i === 2 ? 0 : undefined }}
                key={t}
              >
                <span className="ico">
                  <Icon name={icon} />
                </span>
                <span>
                  <b>{t}</b>
                  <small>{d}</small>
                </span>
              </div>
            ))}
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Memberships</h2>
            {memberships.map((m, i) => (
              <div
                className="li"
                style={{ cursor: "default", marginBottom: i === memberships.length - 1 ? 0 : undefined }}
                key={m.title}
              >
                <span className="ico">{m.abbr}</span>
                <span>
                  <b>{m.title}</b>
                  <small>{m.detail}</small>
                </span>
              </div>
            ))}
          </div>
          {soon.show ? (
            <div className="card dim">
              <div className="avatar big muted" aria-hidden="true">
                +
              </div>
              <div>
                <h2 style={{ fontSize: "1.05rem" }}>More doctors joining soon</h2>
                <p className="mut small" style={{ margin: "4px 0 0" }}>
                  We are expanding our team to serve you better.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <section className="railsec" aria-labelledby="gal-t">
        <div className="railhead">
          <h2 id="gal-t">Our clinic</h2>
        </div>
        <div className="gallery">
          {(gallery.length
            ? gallery
            : [{ id: "w", url: "/images/waiting.jpg", caption: "Our waiting area" }]
          ).map((g) => (
            <figure key={g.id}>
              <Image
                src={g.url}
                alt={g.caption || "Clinic photo"}
                width={420}
                height={300}
                sizes="(max-width: 800px) 100vw, 300px"
              />
              <figcaption>{g.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <p style={{ marginTop: 20 }}>
        <Link className="btn" href="/book">
          Book an appointment
        </Link>
      </p>
    </section>
  );
}
