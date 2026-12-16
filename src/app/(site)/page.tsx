import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { HoursBlock } from "@/components/site/Hours";
import { HeroVideo } from "@/components/site/HeroVideo";
import { MapEmbed } from "@/components/site/MapEmbed";
import { DayPickerCard, NextAvailableCard } from "@/components/site/NextAvailable";
import { ServiceImage } from "@/components/site/ServiceImage";
import { Reviews } from "@/components/site/Reviews";
import { HeroPoster } from "@/components/home/HeroPoster";
import {
  addressLine,
  directionsUrl,
  getBookableServices,
  getClinicHours,
  getContent,
  getDoctors,
  getFaqs,
  getLocation,
  getReviews,
  getSeoSettings,
  mapsEmbedUrl,
} from "@/server/domain/content";
import { formatEuro, initials, priceLabel, telHref } from "@/lib/format";
import { minutesToHHMM } from "@/lib/time";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();
  return {
    title: { absolute: seo.defaultTitle },
    description: seo.defaultDescription,
    alternates: { canonical: "/" },
  };
}

const WHY_ICONS: IconName[] = ["clock", "user", "tag", "pulse"];
const CHANNEL: Record<string, string> = { IN_PERSON: "In person", PHONE: "Phone", VIDEO: "Video" };

export default async function HomePage() {
  const [services, doctors, hero, why, hours, location, reviews, faqs] = await Promise.all([
    getBookableServices(),
    getDoctors(),
    getContent("home.hero"),
    getContent("home.why"),
    getClinicHours(),
    getLocation(),
    getReviews(),
    getFaqs(),
  ]);
  const main = services[0];
  const doctor = doctors[0];
  const phone = location.phones[0] ?? "";
  const grid = services.slice(0, 6); // 6 fills 1, 2 or 3 columns evenly; the rest are one click away
  const lateDays = hours
    .filter((h) => h.ranges.some(([, e]) => e >= 21 * 60))
    .map((h) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][h.weekday]!);
  const lateUntil = Math.max(0, ...hours.flatMap((h) => h.ranges.map(([, e]) => e)));
  const fromPrice = main?.priceCents ?? NaN; // the GP consultation, not the cheapest test

  return (
    <>
      {/* 1. Full-bleed video hero. The poster image is the LCP element; the header overlays it. */}
      <section className="fhero" aria-labelledby="hero-t">
        <HeroPoster imageUrl={hero.imageUrl} />
        <HeroVideo
          sources={[
            { src: "/media/hero.webm", type: "video/webm" },
            { src: "/media/hero.mp4", type: "video/mp4" },
          ]}
        />
        <div className="fin">
          {/* CLIENT DEMO: hero text removed (buttons only); the heading stays for screen readers and SEO. */}
          <h1 id="hero-t" className="sr-only">
            {hero.title}
          </h1>
          <div className="fcta">
            <Link className="btn book" href="/book">
              Book now
            </Link>
            {phone ? (
              <a className="btn glass" href={telHref(phone)}>
                <Icon name="phone" /> Call {phone}
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <div className="hbody">
        {/* Quick facts: the four things patients check first. */}
        <ul className="facts" aria-label="At a glance">
          {lateDays.length ? (
            <li>
              <Icon name="clock" size={18} />
              <span>
                <b>Open late</b> {lateDays.join(" & ")} until {minutesToHHMM(lateUntil)}
              </span>
            </li>
          ) : null}
          {Number.isFinite(fromPrice) ? (
            <li>
              <Icon name="tag" size={18} />
              <span>
                <b>
                  {main?.name ?? "GP visits"} {formatEuro(fromPrice)}
                </b>{" "}
                price shown before you book
              </span>
            </li>
          ) : null}
          <li>
            <Icon name="cal" size={18} />
            <span>
              <b>Book online</b> in about 2 minutes, no account
            </span>
          </li>
          <li>
            <Icon name="map" size={18} />
            <span>
              <b>City centre</b> {location.addressLine2 || "Waterford"}
            </span>
          </li>
        </ul>

        {/* 2. Services, straight after the hero: everything here leads into the booking wizard. */}
        <section className="hsec" aria-labelledby="svc-t">
          <div className="hhead">
            <div>
              <p className="eyebrow">Book online</p>
              <h2 id="svc-t">Choose a service</h2>
            </div>
            <Link className="small" href="/services">
              All services and prices
            </Link>
          </div>
          <div className="svcwrap">
            <div>
              <ul className="svcgrid">
                {grid.map((s) => (
                  <li className="scard" key={s.slug}>
                    <Link className="simg" href={`/services/${s.slug}`} tabIndex={-1} aria-hidden="true">
                      <ServiceImage
                        slug={s.slug}
                        imageUrl={s.imageUrl}
                        sizes="(max-width: 640px) 92vw, (max-width: 1100px) 45vw, 280px"
                      />
                      {s.categoryName ? <span className="rtag">{s.categoryName}</span> : null}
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
              {services.length > grid.length ? (
                <Link className="btn ghost svcmore" href="/services">
                  See all services and prices
                </Link>
              ) : null}
            </div>
            {main ? (
              <aside className="svcside" aria-label="Next available appointment">
                <NextAvailableCard
                  service={main.slug}
                  serviceName={main.name}
                  meta={`${doctor ? `with ${doctor.name} · ` : ""}${main.durationMin} min · ${priceLabel(main)}`}
                />
                <DayPickerCard
                  service={main.slug}
                  serviceName={main.name}
                  doctorName={doctor?.name ?? ""}
                  priceLabel={priceLabel(main)}
                  durationMin={main.durationMin}
                />
              </aside>
            ) : null}
          </div>
        </section>

        {/* 3. Trust: why choose us, with the Medical Council registration slot. */}
        <section className="hsec" aria-labelledby="why-t">
          <div className="hhead">
            <div>
              <p className="eyebrow">Why Royal Medics</p>
              <h2 id="why-t">Why patients choose us</h2>
            </div>
          </div>
          <div className="whygrid">
            {why.map((w, i) => (
              <div className="card why" key={w.title}>
                <span className="wico">
                  <Icon name={WHY_ICONS[i % WHY_ICONS.length]!} size={22} />
                </span>
                <b>{w.title}</b>
                <small>{w.text}</small>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Doctor. */}
        {doctor ? (
          <section className="hsec" aria-labelledby="doc-t">
            <div className="card doc hdoc">
              {doctor.photoUrl ? (
                <Image
                  className="dphoto big"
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
                <p className="eyebrow">Your doctor</p>
                <h2 id="doc-t">{doctor.name}</h2>
                <p className="mut" style={{ margin: "2px 0 10px" }}>
                  {doctor.title}
                  {doctor.qualifications ? ` · ${doctor.qualifications}` : ""}
                </p>
                {doctor.imcNumber ? (
                  <p className="imc">
                    <Icon name="lock" size={16} /> Irish Medical Council registration no. {doctor.imcNumber}
                  </p>
                ) : null}
                {doctor.bio ? <p className="dbio">{doctor.bio}</p> : null}
                {doctor.expertise.length ? (
                  <div className="tags">
                    {doctor.expertise.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                ) : null}
                <div className="row" style={{ marginTop: 8 }}>
                  <Link className="btn" href="/book">
                    Book with {doctor.name.replace(/^Dr\.?\s+/, "Dr ")}
                  </Link>
                  <Link className="btn ghost" href="/about">
                    About the doctor
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* 5. How it works: says exactly what happens next. */}
        <section className="hsec" aria-labelledby="how-t">
          <div className="hhead">
            <div>
              <p className="eyebrow">How it works</p>
              <h2 id="how-t">Three steps, about two minutes</h2>
            </div>
          </div>
          <div className="how">
            <div className="card">
              <h3>Choose a service and time</h3>
              <p className="mut small">The price and length are shown before you enter any details.</p>
            </div>
            <div className="card">
              <h3>Your details and a short questionnaire</h3>
              <p className="mut small">Your answers go to the doctor only and are never sent by email.</p>
            </div>
            <div className="card">
              <h3>Confirm</h3>
              <p className="mut small">
                Pay by card, Apple Pay or Google Pay, or at the clinic where offered. Free changes up to 24
                hours before.
              </p>
            </div>
          </div>
        </section>

        {/* 6. Reviews (live Google data only; never invented). */}
        {reviews.configured ? (
          <section className="hsec" aria-label="Patient reviews">
            <Reviews reviews={reviews} />
          </section>
        ) : null}

        {/* 7. Location and hours. */}
        <section className="hsec" aria-labelledby="loc-t">
          <div className="locgrid">
            <div className="card">
              <p className="eyebrow">Find us</p>
              <h2 id="loc-t" style={{ margin: "2px 0 8px" }}>
                {location.addressLine1}
              </h2>
              <p className="mut" style={{ margin: "0 0 12px" }}>
                {location.addressLine2 ? `${location.addressLine2}, ` : ""}
                {location.town} {location.eircode}
              </p>
              <div className="row" style={{ marginBottom: 16 }}>
                <a
                  className="btn ghost sm"
                  href={directionsUrl(location)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icon name="map" /> Directions
                </a>
                {phone ? (
                  <a className="btn ghost sm" href={telHref(phone)}>
                    <Icon name="phone" /> {phone}
                  </a>
                ) : null}
              </div>
              <h3 style={{ marginBottom: 6 }}>Opening hours</h3>
              <HoursBlock hours={hours} />
              <p style={{ margin: "8px 0 0" }}>
                <Link className="small" href="/evening-weekend-gp-waterford">
                  Evening and weekend GP in Waterford
                </Link>
              </p>
            </div>
            <MapEmbed
              src={mapsEmbedUrl(location)}
              address={addressLine(location)}
              directions={directionsUrl(location)}
            />
          </div>
        </section>

        {/* 8. FAQ teaser. */}
        {faqs.length ? (
          <section className="hsec" aria-labelledby="faq-t">
            <div className="hhead">
              <div>
                <p className="eyebrow">Questions</p>
                <h2 id="faq-t">Before you book</h2>
              </div>
              <Link className="small" href="/faqs">
                All FAQs
              </Link>
            </div>
            <div className="faqgrid">
              {faqs.slice(0, 4).map((f) => (
                <details key={f.id}>
                  <summary>{f.question}</summary>
                  <p>{f.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        <div className="alert red" style={{ marginTop: 18 }}>
          <b>Medical emergency?</b> Call <b>112</b> or <b>999</b>, or go to your nearest Emergency Department.
          Do not book online.
        </div>
      </div>
    </>
  );
}
