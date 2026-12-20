import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { JsonLd } from "@/components/site/JsonLd";
import { Markdown } from "@/components/site/Markdown";
import { physicianJsonLd } from "@/components/site/seo";
import { getContent, getDoctors, getGallery } from "@/server/domain/content";
import { initials } from "@/lib/format";
import { DoorReveal } from "@/components/motion/DoorReveal";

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
    <>
      <section className="sec">
        <p className="eyebrow">Our story</p>
        <h1>About Royal Medics</h1>
        <p className="lead">
          A dedicated general practice in Waterford city, committed to compassionate, evidence-based medicine
          for every patient.
        </p>

        {doctors.map((d) => (
          <div className="card doc doccard" key={d.id} id={d.slug} style={{ marginTop: "var(--s-32)" }}>
            {d.photoUrl ? (
              <Image className="dphoto" src={d.photoUrl} alt={d.name} width={96} height={96} />
            ) : (
              <div className="avatar big" aria-hidden="true">
                {initials(d.name)}
              </div>
            )}
            <div>
              <p className="eyebrow">{d.title}</p>
              <h2 style={{ margin: "0 0 4px" }}>{d.name}</h2>
              <p className="small mut" style={{ margin: "0 0 4px" }}>
                {d.qualifications}
              </p>
              {d.imcNumber ? (
                <p className="small" style={{ margin: "0 0 12px" }}>
                  Medical Council registration no. {d.imcNumber}
                </p>
              ) : null}
              <p className="mut" style={{ maxWidth: "65ch" }}>
                {d.bio}
              </p>
              {d.expertise.length ? (
                <>
                  <p className="small" style={{ margin: "16px 0 8px" }}>
                    <b>Areas of interest</b>
                  </p>
                  <div className="tags">
                    {d.expertise.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                </>
              ) : null}
              {d.yearsExperience || d.bookableOnline ? (
                <div className="docfoot">
                  {d.yearsExperience ? (
                    <p className="stat">
                      <b>{d.yearsExperience}+</b> years in general practice
                    </p>
                  ) : (
                    <span />
                  )}
                  {d.bookableOnline ? (
                    <Link className="btn" href="/book">
                      Book with {d.name}
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>
            <JsonLd data={physicianJsonLd(d)} />
          </div>
        ))}

        <div className="pairs">
          <div className="card">
            <h2>A clinic that truly listens</h2>
            <Markdown md={story.markdown} className="prose mut" />
          </div>
          <div className="card">
            <h2>An approach centred on you</h2>
            <p className="mut small" style={{ margin: "0 0 16px" }}>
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
            <h2>Qualifications</h2>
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
          <div className="card">
            <h2>Memberships</h2>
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
            <div className="card dim wide">
              <div className="avatar big muted" aria-hidden="true">
                +
              </div>
              <div>
                <h2>More doctors joining soon</h2>
                <p className="mut small" style={{ margin: "4px 0 0" }}>
                  We are expanding our team to serve you better.
                </p>
              </div>
            </div>
          ) : null}
        </div>
        <section className="railsec" aria-labelledby="gal-t">
          <div className="railhead">
            <h2 id="gal-t">Our clinic</h2>
          </div>
          {gallery.length > 1 ? (
            <div className="gallery">
              {gallery.map((g) => (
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
          ) : (
            // One photo: show it large beside the practical details instead of a lonely thumbnail.
            <div className="card clinicfeature">
              <Image
                src={gallery[0]?.url ?? "/images/waiting.jpg"}
                alt={gallery[0]?.caption || "Our waiting area"}
                width={720}
                height={480}
                sizes="(max-width: 800px) 100vw, 560px"
              />
              <div>
                <h3>{gallery[0]?.caption || "Our waiting area"}</h3>
                <p className="mut">
                  We are on the first floor above Careline Pharmacy on Barronstrand Street, in the pedestrian
                  centre of Waterford. Access is by stairs: if you need help, phone before your visit and we
                  will make arrangements.
                </p>
                <div className="row">
                  <Link className="btn" href="/book">
                    Book an appointment
                  </Link>
                  <Link className="btn ghost" href="/contact">
                    Directions and hours
                  </Link>
                </div>
              </div>
            </div>
          )}
        </section>
        {gallery.length > 1 ? (
          <p style={{ marginTop: "var(--s-32)" }}>
            <Link className="btn" href="/book">
              Book an appointment
            </Link>
          </p>
        ) : null}
      </section>
      {/* 3D door reveal: the clinic opens onto booking (also on the homepage). */}
      <DoorReveal />
    </>
  );
}
