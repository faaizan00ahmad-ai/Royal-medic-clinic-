import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { SpecIcon, SpecialtyGrid } from "@/components/home/Specialties";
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
 * Tagline under review by the partners (Dr Siddig, Dec 2026). Option B, "Consultant-led care.
 * Closer to you.", may only be used once consultants lead the care pathway.
 */
const TAGLINE = ["Expert care.", "Specialist minds.", "One destination."];
const CHANNEL: Record<string, string> = { IN_PERSON: "In person", PHONE: "Phone", VIDEO: "Video" };

export default async function HomePage() {
  const [services, doctors, hero, hours, location, reviews, faqs] = await Promise.all([
    getBookableServices(),
    getDoctors(),
    getContent("home.hero"),
    getClinicHours(),
    getLocation(),
    getReviews(),
    getFaqs(),
  ]);
  const main = services[0];
  const doctor = doctors[0];
  const phone = location.phones[0] ?? "";
  const grid = services.slice(0, 6); // 6 fills 1, 2 or 3 columns evenly; the rest are one click away

  return (
    <>
      {/* 1. Hero: the three things a visitor must understand in five seconds. */}
      <section className="fhero h2hero" aria-labelledby="hero-t">
        <HeroPoster imageUrl={hero.imageUrl} />
        <HeroVideo
          sources={[
            { src: "/media/hero.webm", type: "video/webm" },
            { src: "/media/hero.mp4", type: "video/mp4" },
          ]}
        />
        <div className="fin">
          <p className="eyebrow">Royal Medics · GP and specialist care</p>
          <h1 id="hero-t" className="tagline">
            {TAGLINE.map((t) => (
              <span key={t}>{t} </span>
            ))}
          </h1>
          <p className="fsub">
            Comprehensive primary care and access to experienced doctors and consultants across multiple
            specialties, under one roof.
          </p>
          <div className="fcta">
            <Link className="btn book" href="/book">
              Book an appointment
            </Link>
            <a className="btn glass" href="#specialties">
              Explore specialties
            </a>
          </div>
          <ul className="proof" aria-label="What we offer">
            <li>
              <SpecIcon name="gp" size={20} /> Primary care
            </li>
            <li>
              <SpecIcon name="joined" size={20} /> Consultant specialties
            </li>
            <li>
              <SpecIcon name="video" size={20} /> Video consultations
            </li>
          </ul>
        </div>
      </section>

      <div className="hbody">
        {/* 2. Specialties: the clinic's main difference, straight after the hero. */}
        <section className="hsec spband" id="specialties" aria-labelledby="sp-t">
          <div className="sphead">
            <p className="eyebrow">Specialist care</p>
            <h2 id="sp-t">Many areas of expertise. One clinic.</h2>
            <p>Experienced doctors and consultants across a range of specialties, alongside your GP.</p>
          </div>
          <SpecialtyGrid />
        </section>

        {/* 3. The approach: primary care and specialist expertise, joined up. */}
        <section className="hsec" aria-labelledby="ap-t">
          <div className="hhead">
            <div>
              <p className="eyebrow">The Royal Medics approach</p>
              <h2 id="ap-t">Joined-up care, from first visit to specialist advice</h2>
            </div>
          </div>
          <ol className="approach">
            <li>
              <span className="apico">
                <SpecIcon name="gp" />
              </span>
              <b>Start with an experienced doctor</b>
              <small>A thorough assessment, with time to listen and explain.</small>
            </li>
            <li>
              <span className="apico">
                <SpecIcon name="joined" />
              </span>
              <b>The right specialist expertise</b>
              <small>When you need more, we guide you to the right specialist without starting again.</small>
            </li>
            <li>
              <span className="apico">
                <SpecIcon name="plan" />
              </span>
              <b>Care that stays joined up</b>
              <small>Results, next steps and follow-up explained clearly, in one place.</small>
            </li>
          </ol>
        </section>

        {/* 4. Video consultations and the introductory film. */}
        <section className="hsec vfilm" aria-label="Video consultations and introductory film">
          <div className="vcard">
            <span className="apico">
              <SpecIcon name="video" />
            </span>
            <p className="eyebrow">Also available</p>
            <h2>Video consultations</h2>
            <p>
              See a doctor from home or work, where clinically appropriate. Useful for follow-ups, results and
              advice.
            </p>
            <Link className="btn" href="/contact">
              Ask about video consultations
            </Link>
          </div>
          <figure className="film">
            <picture>
              <source type="image/avif" srcSet="/media/hero-poster-960.avif" />
              <img src="/media/hero-poster.jpg" alt="" loading="lazy" decoding="async" />
            </picture>
            <span className="play" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
            <figcaption>
              <b>Meet Royal Medics</b>
              <span>Our clinic, our doctors and our approach. Introductory film coming soon.</span>
            </figcaption>
          </figure>
        </section>

        {/* 5. Book online: everything here leads into the booking wizard. */}
        <section className="hsec" aria-labelledby="svc-t">
          <div className="hhead">
            <div>
              <p className="eyebrow">Book online</p>
              <h2 id="svc-t">Book an appointment</h2>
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

        {/* 6. Doctors. Consultant profiles are added once each arrangement is confirmed. */}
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
                <p className="eyebrow">Our doctors</p>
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
