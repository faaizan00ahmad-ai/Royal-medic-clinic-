import type { Metadata } from "next";
import { Fragment } from "react";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { SPECIALTIES, SpecIcon } from "@/components/home/Specialties";
import { PackageCard } from "@/components/packages/PackageCard";
import { HoursBlock } from "@/components/site/Hours";
import { MapEmbed } from "@/components/site/MapEmbed";
import { DayPickerCard } from "@/components/site/NextAvailable";
import { ServiceImage } from "@/components/site/ServiceImage";
import { Reviews } from "@/components/site/Reviews";
import { GROUPS, MOVED_SERVICES, TIERS, inGroup } from "@/content/packages";
import { PHOTOS, pxImg } from "@/lib/photos";
import { DepthStory } from "@/components/motion/DepthStory";
import { DoorReveal } from "@/components/motion/DoorReveal";
import { ScrollPath } from "@/components/motion/ScrollPath";
import {
  addressLine,
  addressPending,
  directionsUrl,
  getBookableServices,
  getClinicHours,
  getDoctors,
  getFaqs,
  getLocation,
  getReviews,
  getSeoSettings,
  mapsEmbedUrl,
} from "@/server/domain/content";
import { initials, priceLabel, telHref } from "@/lib/format";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();
  return {
    title: { absolute: seo.defaultTitle },
    description: seo.defaultDescription,
    alternates: { canonical: "/" },
  };
}

/**
 * "Sanctuary" homepage, the direction chosen by the client (Dec 2026). The headline uses tagline B;
 * "consultant-led" must stay true: consultants must lead the specialist pathways before launch
 * (the admin dashboard warns until a consultant is added).
 */
/** Specialties named in the client's service and price list (Dec 2026). */
const TEAM_AREAS = [
  "General practice",
  "Cardiology",
  "Endocrinology and diabetes",
  "Dermatology",
  "Women's and men's health",
  "Sexual health",
];

const CHANNEL: Record<string, string> = { IN_PERSON: "In person", PHONE: "Phone", VIDEO: "Video" };

const THREE = [
  {
    k: "01",
    t: "Comprehensive primary healthcare",
    d: "Your GP care, from everyday concerns to check-ups and ongoing conditions.",
  },
  {
    k: "02",
    t: "Experienced consultants across multiple specialties",
    d: "Cardiology, Diabetes and Endocrinology, Women’s Health, Orthopaedics, Dermatology and more.",
  },
  {
    k: "03",
    t: "Expertise under one roof",
    d: "Different areas of medical expertise, brought together in one premium, modern clinic.",
  },
];

function Arrow() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export default async function HomePage() {
  const [services, doctors, hours, location, reviews, faqs] = await Promise.all([
    getBookableServices(),
    getDoctors(),
    getClinicHours(),
    getLocation(),
    getReviews(),
    getFaqs(),
  ]);
  const pending = addressPending(location);
  const main = services[0];
  const doctor = doctors[0];
  const phone = location.phones[0] ?? "";
  const grid = services.filter((s) => !MOVED_SERVICES.has(s.slug)).slice(0, 6);

  return (
    <>
      {/* 1. Hero: primary care + consultants + one roof, in the first five seconds. */}
      <section className="sx-hero" aria-labelledby="hero-t">
        <div className="sx-hero-grid">
          <div className="sx-copy">
            <p className="eyebrow">Consultant-led · Private · Personal</p>
            <h1 id="hero-t">
              <span>Consultant-led care.</span> <em>Closer to you.</em>
            </h1>
            <p className="sx-sub">
              We bring primary healthcare together with access to experienced doctors and consultants across
              several specialties.
            </p>
            <div className="sx-ctas">
              <Link className="btn" href="/book">
                Book an appointment <Arrow />
              </Link>
              <Link className="btn ghost" href="/packages">
                Health check packages
              </Link>
            </div>
            <ul className="sx-proof" aria-label="What we offer">
              <li>
                <SpecIcon name="gp" size={18} /> Primary healthcare
              </li>
              <li>
                <SpecIcon name="joined" size={18} /> Consultant specialties
              </li>
              <li>
                <SpecIcon name="video" size={18} /> Video consultations
              </li>
            </ul>
          </div>
          <figure className="sx-portrait">
            {/* eslint-disable-next-line @next/next/no-img-element -- stock placeholder until the clinic's photo shoot */}
            <img
              {...pxImg(PHOTOS.womanDoctor2, "(max-width: 900px) 100vw, 40vw")}
              alt=""
              fetchPriority="high"
            />
          </figure>
          <div className="sx-side">
            {main ? (
              <div className="sx-glass">
                <DayPickerCard
                  service={main.slug}
                  serviceName={main.name}
                  doctorName={doctor?.name ?? ""}
                  priceLabel={priceLabel(main)}
                  durationMin={main.durationMin}
                />
              </div>
            ) : null}
            <ul className="sx-icons" aria-label="Why Royal Medics">
              <li>
                <SpecIcon name="plan" size={20} />
                Experienced consultants
              </li>
              <li>
                <SpecIcon name="gp" size={20} />
                GP and specialist care
              </li>
              <li>
                <SpecIcon name="video" size={20} />
                Video consultations
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 2. The broader approach: 3D depth parallax. */}
      <DepthStory />

      <div className="sx-wrap">
        <section className="sx-sec sx-after-depth" aria-label="What we offer">
          <ul className="sx-three">
            {THREE.map((s) => (
              <li key={s.k}>
                <span>{s.k}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Live heartbeat scroll path through the heart tests. */}
        <section className="sx-sec" aria-labelledby="hb-t">
          <ScrollPath
            kind="ecg"
            ordered={false}
            label="Heart care at Royal Medics"
            head={
              <>
                <p className="eyebrow">Cardiology</p>
                <h2 id="hb-t">
                  Your heart, <em>looked after.</em>
                </h2>
                <p className="sx-lead">
                  Heart health assessment and screening, with a consultant-led pathway.
                </p>
              </>
            }
          >
            {inGroup("heart").map((p) => (
              <Fragment key={p.slug}>
                <p className="sp-num">Heart test</p>
                <h3>{p.name}</h3>
                <p>{p.summary}</p>
                <span className="sp-price">{p.price}</span>
                <Link className="btn light sm" href={`/packages/${p.slug}`}>
                  See what&rsquo;s included
                </Link>
              </Fragment>
            ))}
            <>
              <p className="sp-num">Next step</p>
              <h3>
                Not sure which test? <em>Ask us.</em>
              </h3>
              <p>Tell us what you&rsquo;d like checked and we&rsquo;ll suggest the right test.</p>
              <Link className="btn light sm" href="/packages#heart">
                See heart tests
              </Link>
            </>
          </ScrollPath>
        </section>

        {/* 3. Specialties. */}
        <section className="sx-sec sx-center" id="specialties" aria-labelledby="sp-t">
          <p className="eyebrow">Specialist care</p>
          <h2 id="sp-t">Our specialties</h2>
          <p className="sx-lead">
            Experienced doctors and consultants across a range of specialties, alongside your GP.
          </p>
          <ul className="sx-pills">
            {SPECIALTIES.map((a) => (
              <li key={a.key}>
                <Link href={a.href}>
                  <SpecIcon name={a.key} size={22} />
                  {a.key === "more" ? "Other specialist services" : a.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 4. Health check packages (tiers first, then every other group). */}
        <section className="sx-sec" aria-labelledby="pk-t">
          <div className="sx-head">
            <div>
              <p className="eyebrow">Packages</p>
              <h2 id="pk-t">Health check packages</h2>
              <p className="sx-lead">
                A full picture of your health in one visit, with every result explained by a doctor.
              </p>
            </div>
            <Link href="/packages">
              Compare all packages <Arrow />
            </Link>
          </div>
          <ul className="pk-grid tiers">
            {TIERS.map((p) => (
              <PackageCard key={p.slug} p={p} />
            ))}
          </ul>
          <nav className="pk-jump home" aria-label="More packages and treatments">
            <span>Also available:</span>
            {GROUPS.filter((g) => g.key !== "checks").map((g) => (
              <Link key={g.key} href={`/packages#${g.key}`}>
                {g.name}
              </Link>
            ))}
          </nav>
        </section>
      </div>

      {/* 3D door reveal, opening onto booking. */}
      <DoorReveal />

      <div className="sx-wrap">
        {/* 5. Book online. */}
        <section className="sx-sec" aria-labelledby="svc-t">
          <div className="sx-head">
            <div>
              <p className="eyebrow">Book online</p>
              <h2 id="svc-t">Book an appointment</h2>
            </div>
            <Link href="/services">
              All services and prices <Arrow />
            </Link>
          </div>
          <ul className="sx-svc">
            {grid.map((s) => (
              <li key={s.slug}>
                <Link className="simg" href={`/services/${s.slug}`} tabIndex={-1} aria-hidden="true">
                  <ServiceImage
                    slug={s.slug}
                    imageUrl={s.imageUrl}
                    sizes="(max-width: 720px) 92vw, (max-width: 1100px) 45vw, 380px"
                  />
                </Link>
                <div className="sbody">
                  <h3>
                    <Link href={`/services/${s.slug}`}>{s.name}</Link>
                  </h3>
                  <p className="smeta">
                    {s.durationMin} min · {s.channels.map((c) => CHANNEL[c] ?? c).join(" or ")}
                  </p>
                </div>
                <div className="sfoot">
                  <span className="price">{priceLabel(s)}</span>
                  <Link
                    className="btn sm"
                    href={`/book?service=${s.slug}`}
                    aria-label={`Book ${s.name}, ${priceLabel(s)}`}
                  >
                    Book
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* 6. Video consultations + introductory film. */}
        <section className="sx-sec sx-video" aria-label="Video consultations and introductory film">
          <div className="sx-vcard">
            <figure className="sx-pic sx-vpic">
              {/* eslint-disable-next-line @next/next/no-img-element -- stock placeholder */}
              <img {...pxImg(PHOTOS.videoCall, "(max-width: 900px) 100vw, 45vw")} alt="" loading="lazy" />
            </figure>
            <p className="eyebrow">Also available</p>
            <h2>Video consultations</h2>
            <p>Convenient access to medical professionals by video, where clinically appropriate.</p>
            <Link className="btn" href="/contact">
              Ask about video consultations
            </Link>
          </div>
          <figure className="sx-film">
            {/* eslint-disable-next-line @next/next/no-img-element -- stock placeholder */}
            <img {...pxImg(PHOTOS.receptionTeam, "100vw")} alt="" loading="lazy" />
            <span className="sx-play" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
            <figcaption>
              <b>Meet Royal Medics</b>
              Our clinic, our doctors and consultants, and our approach to healthcare. Introductory film
              coming soon.
            </figcaption>
          </figure>
        </section>

        {/* 7. Medical team (client, 21 Dec 2026: Dr Khalid is one of several doctors). */}
        {doctor ? (
          <section className="sx-sec" aria-labelledby="doc-t">
            <div className="sx-doc">
              {doctor.photoUrl ? (
                <Image
                  className="dphoto"
                  src={doctor.photoUrl}
                  alt={`Photo of ${doctor.name}`}
                  width={140}
                  height={140}
                />
              ) : (
                <span className="avatar big" aria-hidden="true">
                  {initials(doctor.name)}
                </span>
              )}
              <div>
                <p className="eyebrow">Our medical team</p>
                <h2 id="doc-t">GPs and consultants, one team</h2>
                <p className="dbio">
                  Royal Medics brings together GPs and consultants across a range of specialties. You see the
                  right clinician for your concern, and your care stays joined up from first visit to
                  follow-up.
                </p>
                <ul className="sx-disc" aria-label="Areas our team covers">
                  {TEAM_AREAS.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
                <p className="sx-docname">
                  <b>{doctor.name}</b> · {doctor.title}
                  {doctor.qualifications ? ` · ${doctor.qualifications}` : ""}
                </p>
                {doctor.imcNumber ? (
                  <p className="imc">
                    <Icon name="lock" size={14} /> Irish Medical Council registration no. {doctor.imcNumber}
                  </p>
                ) : null}
                <div className="row">
                  <Link className="btn" href="/book">
                    Book an appointment
                  </Link>
                  <Link className="btn ghost" href="/about">
                    Meet our medical team
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* 8. Reviews (live Google data only; never invented). */}
        {reviews.configured ? (
          <section className="sx-sec" aria-label="Patient reviews">
            <Reviews reviews={reviews} />
          </section>
        ) : null}

        {/* 9. Find us. */}
        <section className="sx-sec" aria-labelledby="loc-t">
          <div className="sx-loc">
            <div className="card">
              <p className="eyebrow">Find us</p>
              <h2 id="loc-t" style={{ margin: "10px 0 6px" }}>
                {pending ? location.town : location.addressLine1}
              </h2>
              <p className="mut" style={{ margin: "0 0 16px" }}>
                {pending
                  ? `${location.addressLine1}. Call or email us in the meantime.`
                  : `${location.addressLine2 ? `${location.addressLine2}, ` : ""}${location.town} ${location.eircode}`}
              </p>
              <div className="row" style={{ marginBottom: 20, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {pending ? null : (
                  <a
                    className="btn ghost sm"
                    href={directionsUrl(location)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon name="map" /> Directions
                  </a>
                )}
                {phone ? (
                  <a className="btn ghost sm" href={telHref(phone)}>
                    <Icon name="phone" /> {phone}
                  </a>
                ) : null}
              </div>
              <h3 style={{ marginBottom: 8 }}>Opening hours</h3>
              <HoursBlock hours={hours} />
            </div>
            <MapEmbed
              src={mapsEmbedUrl(location)}
              address={addressLine(location)}
              directions={directionsUrl(location)}
              pending={pending}
            />
          </div>
        </section>

        {/* 10. FAQs + emergency notice. */}
        {faqs.length ? (
          <section className="sx-sec" aria-labelledby="faq-t">
            <div className="sx-head">
              <div>
                <p className="eyebrow">Questions</p>
                <h2 id="faq-t">Before you book</h2>
              </div>
              <Link href="/faqs">
                All FAQs <Arrow />
              </Link>
            </div>
            <div className="sx-faq">
              {faqs.slice(0, 4).map((f) => (
                <details key={f.id}>
                  <summary>{f.question}</summary>
                  <p>{f.answer}</p>
                </details>
              ))}
            </div>
            <p className="sx-sos">
              <b>Medical emergency?</b> Call <b>112</b> or <b>999</b>, or go to your nearest Emergency
              Department. Do not book online.
            </p>
          </section>
        ) : null}
      </div>
    </>
  );
}
