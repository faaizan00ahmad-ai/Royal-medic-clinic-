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
import { ScrollPath } from "@/components/motion/ScrollPath";
import {
  addressLine,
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

/**
 * "Sanctuary" homepage, the direction chosen by the client (Dec 2026). The headline uses tagline B;
 * "consultant-led" must stay true: consultants must lead the specialist pathways before launch
 * (the admin dashboard warns until a consultant is added).
 */
const CHANNEL: Record<string, string> = { IN_PERSON: "In person", PHONE: "Phone", VIDEO: "Video" };

/** "22:00" → "10pm", "18:30" → "6.30pm" (Irish style for headlines). */
function friendlyTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const h12 = h % 12 || 12;
  return `${h12}${m ? `.${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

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
  const main = services[0];
  const doctor = doctors[0];
  const phone = location.phones[0] ?? "";
  const grid = services.filter((s) => !MOVED_SERVICES.has(s.slug)).slice(0, 6);
  // Facts for the hook, all from live data (admin changes to hours or prices update the hero).
  const latestClose = Math.max(0, ...hours.flatMap((d) => d.ranges.map(([, e]) => e)));
  const evenings = latestClose >= 19 * 60;
  const town = location.town || "Waterford";
  const street = location.addressLine2 ?? location.addressLine1;
  const proof = doctor
    ? [doctor.name, doctor.qualifications, doctor.imcNumber ? `IMC no. ${doctor.imcNumber}` : null]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <>
      {/* 1. Hero: where, when, how much and who, in the first five seconds (UI/UX audit, Dec 2026). */}
      <section className="sx-hero" aria-labelledby="hero-t">
        <div className="sx-hero-grid">
          <div className="sx-copy">
            <p className="eyebrow">GP and consultants · {street}</p>
            <h1 id="hero-t">
              <span>Consultant-led care in {town}.</span>{" "}
              <em>{evenings ? `Evenings until ${friendlyTime(latestClose)}.` : "Closer to you."}</em>
            </h1>
            <p className="sx-sub">
              See a GP, or a consultant across several specialties, in {town} city centre.
              {main ? ` ${main.name} ${priceLabel(main)}, with the price shown before you book.` : ""}
            </p>
            <div className="sx-ctas">
              <Link className="btn" href="/book">
                Book an appointment <Arrow />
              </Link>
              <Link className="btn ghost" href="/packages">
                Health check packages
              </Link>
            </div>
            <ul className="sx-facts" aria-label="At a glance">
              {evenings ? (
                <li>
                  <Icon name="clock" size={16} /> Evening clinics until {minutesToHHMM(latestClose)}
                </li>
              ) : null}
              <li>
                <Icon name="cal" size={16} /> Book online in a few steps
              </li>
              <li>
                <SpecIcon name="video" size={16} /> Video consultations
              </li>
            </ul>
            {proof ? (
              <Link className="sx-cred" href="/about">
                <span className="avatar" aria-hidden="true">
                  {doctor ? initials(doctor.name) : ""}
                </span>
                <span>
                  <b>{proof}</b>
                  <small>
                    {doctor?.imcNumber
                      ? "Registered with the Irish Medical Council"
                      : doctor?.title || "Our doctor"}
                  </small>
                </span>
              </Link>
            ) : null}
          </div>
          <figure className="sx-portrait">
            {/* eslint-disable-next-line @next/next/no-img-element -- stock image until the clinic's photo shoot */}
            <img
              {...pxImg(PHOTOS.womanDoctor2, "(max-width: 900px) 100vw, 40vw")}
              alt=""
              fetchPriority="high"
            />
          </figure>
          {main ? (
            <div className="sx-side">
              <div className="sx-glass">
                <DayPickerCard
                  service={main.slug}
                  serviceName={main.name}
                  doctorName={doctor?.name ?? ""}
                  priceLabel={priceLabel(main)}
                  durationMin={main.durationMin}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <div className="sx-wrap">
        {/* 2. Book online: the main conversion section, straight after the hero. */}
        <section className="sx-sec" aria-labelledby="svc-t">
          <div className="sx-head">
            <div>
              <p className="eyebrow">Book online</p>
              <h2 id="svc-t">
                Book an appointment, <em>price first.</em>
              </h2>
              <p className="sx-lead">Every price is shown before you book, with free times live.</p>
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
      </div>

      {/* 3. The broader approach: 3D depth parallax, as the transition into specialist care. */}
      <DepthStory />

      <div className="sx-wrap">
        {/* 4. Specialties. */}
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

        {/* 5. Health check packages (tiers first, then every other group). */}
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

        {/* 6. Live heartbeat scroll path through the heart tests. */}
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

        {/* 7. Video consultations (the "Meet Royal Medics" film card returns when the film exists). */}
        <section className="sx-sec sx-video solo" aria-label="Video consultations">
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
        </section>

        {/* 8. Doctors. */}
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
                <p className="eyebrow">Our doctors</p>
                <h2 id="doc-t">{doctor.name}</h2>
                <p className="mut" style={{ margin: "4px 0 12px" }}>
                  {doctor.title}
                  {doctor.qualifications ? ` · ${doctor.qualifications}` : ""}
                </p>
                {doctor.imcNumber ? (
                  <p className="imc">
                    <Icon name="lock" size={14} /> Irish Medical Council registration no. {doctor.imcNumber}
                  </p>
                ) : null}
                {doctor.bio ? <p className="dbio">{doctor.bio}</p> : null}
                <div className="row">
                  <Link className="btn" href="/book">
                    Book with {doctor.name.replace(/^Dr\.?\s+/, "Dr ")}
                  </Link>
                  <Link className="btn ghost" href="/about">
                    About our team
                  </Link>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* 9. Reviews (live Google data only; never invented). */}
        {reviews.configured ? (
          <section className="sx-sec" aria-label="Patient reviews">
            <Reviews reviews={reviews} />
          </section>
        ) : null}

        {/* 10. Find us. */}
        <section className="sx-sec" aria-labelledby="loc-t">
          <div className="sx-loc">
            <div className="card">
              <p className="eyebrow">Find us</p>
              <h2 id="loc-t" style={{ margin: "10px 0 6px" }}>
                {location.addressLine1}
              </h2>
              <p className="mut" style={{ margin: "0 0 16px" }}>
                {location.addressLine2 ? `${location.addressLine2}, ` : ""}
                {location.town} {location.eircode}
              </p>
              <div className="row" style={{ marginBottom: 20, display: "flex", gap: 8, flexWrap: "wrap" }}>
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
              <h3 style={{ marginBottom: 8 }}>Opening hours</h3>
              <HoursBlock hours={hours} />
            </div>
            <MapEmbed
              src={mapsEmbedUrl(location)}
              address={addressLine(location)}
              directions={directionsUrl(location)}
            />
          </div>
        </section>

        {/* 11. FAQs + emergency notice. */}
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
