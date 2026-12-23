import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { HoursBlock } from "@/components/site/Hours";
import { MapEmbed } from "@/components/site/MapEmbed";
import { Reviews } from "@/components/site/Reviews";
import {
  addressLine,
  addressPending,
  directionsUrl,
  getClinicHours,
  getContent,
  getLocation,
  getPublicClosures,
  getReviews,
  mapsEmbedUrl,
} from "@/server/domain/content";
import { telHref } from "@/lib/format";
import { fmtDateStr, todayLocal } from "@/lib/time";
import { ContactForm } from "./ContactForm";
import { pkg } from "@/content/packages";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const l = await getLocation();
  return {
    title: {
      absolute: "Contact Royal Medics · Private GP and Specialists, Dublin",
    },
    description: addressPending(l)
      ? `Royal Medics is opening in Dublin. Phone ${l.phones[0] ?? ""}, email or send a message. Opening hours and accessibility.`
      : `${addressLine(l)}. Phone ${l.phones[0] ?? ""}. Opening hours, map and accessibility.`,
    alternates: { canonical: "/contact" },
  };
}

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  const chosen = pkg((await searchParams).package ?? "");
  const [l, hours, intro, reviews, closures] = await Promise.all([
    getLocation(),
    getClinicHours(),
    getContent("contact.intro"),
    getReviews(),
    getPublicClosures(todayLocal(new Date())),
  ]);
  const pending = addressPending(l);
  return (
    <section className="sec">
      <p className="eyebrow">Get in touch</p>
      <h1>{pending ? "Contact us" : "Contact and directions"}</h1>
      <p className="lead">{intro.text}</p>
      <div className="row quickacts">
        {l.phones[0] ? (
          <a className="btn" href={telHref(l.phones[0])}>
            <Icon name="phone" /> Call {l.phones[0]}
          </a>
        ) : null}
        {pending ? null : (
          <a className="btn ghost" href={directionsUrl(l)} target="_blank" rel="noopener noreferrer">
            <Icon name="map" /> Get directions
          </a>
        )}
        <Link className="btn ghost" href="/book">
          <Icon name="cal" /> Book online
        </Link>
      </div>
      <div className="dash2" style={{ marginTop: 20 }}>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Visit or call</h2>
            <div className="li" style={{ cursor: "default" }}>
              <span className="ico">
                <Icon name="home" />
              </span>
              <span>
                <b>{pending ? l.town : l.addressLine1}</b>
                <small>
                  {pending
                    ? l.addressLine1
                    : [l.addressLine2, `${l.town} ${l.eircode}`].filter(Boolean).join(", ")}
                </small>
              </span>
            </div>
            {l.phones.map((p) => (
              <a className="li" href={telHref(p)} key={p}>
                <span className="ico">
                  <Icon name="phone" />
                </span>
                <span>
                  <b>{p}</b>
                  <small>Tap to call</small>
                </span>
              </a>
            ))}
            <a className="li" href={`mailto:${l.email}`} style={{ marginBottom: 0 }}>
              <span className="ico">
                <Icon name="mail" />
              </span>
              <span>
                <b>{l.email}</b>
                <small>We reply within one working day</small>
              </span>
            </a>
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Opening hours</h2>
            <HoursBlock
              hours={hours}
              note="Extra sessions are sometimes added on other days: see online booking. For emergencies call 112 or 999."
            />
            {closures.length ? (
              <div className="note" style={{ marginTop: 12, marginBottom: 0 }}>
                <b>Closed:</b>{" "}
                {closures
                  .map(
                    (c) =>
                      `${fmtDateStr(c.startDate)}${c.endDate !== c.startDate ? ` to ${fmtDateStr(c.endDate)}` : ""}${c.partial ? " (part of the day)" : ""}`,
                  )
                  .join("; ")}
              </div>
            ) : null}
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Getting here and accessibility</h2>
            <p className="mut small" style={{ margin: 0 }}>
              {l.accessibility}
            </p>
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Send us a message</h2>
            <ContactForm
              defaultMessage={
                chosen
                  ? `I would like to book the ${chosen.name} (${chosen.price}). Please contact me with available times.`
                  : ""
              }
            />
          </div>
          <MapEmbed
            src={mapsEmbedUrl(l)}
            address={addressLine(l)}
            directions={directionsUrl(l)}
            pending={pending}
          />
          <Reviews reviews={reviews} />
        </div>
      </div>
    </section>
  );
}
