import type { Metadata } from "next";
import { Icon } from "@/components/ui/Icon";
import { HoursBlock } from "@/components/site/Hours";
import { MapEmbed } from "@/components/site/MapEmbed";
import { Reviews } from "@/components/site/Reviews";
import {
  addressLine,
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

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const l = await getLocation();
  return {
    title: {
      absolute: `Contact & Directions · Royal Medics GP, ${l.addressLine2 ?? l.addressLine1}, Waterford`,
    },
    description: `${l.addressLine1}, ${l.addressLine2 ?? ""}, ${l.town} ${l.eircode}. Phone ${l.phones[0] ?? ""}. Opening hours, map and accessibility.`,
    alternates: { canonical: "/contact" },
  };
}

export default async function ContactPage() {
  const [l, hours, intro, reviews, closures] = await Promise.all([
    getLocation(),
    getClinicHours(),
    getContent("contact.intro"),
    getReviews(),
    getPublicClosures(todayLocal(new Date())),
  ]);
  return (
    <section className="sec">
      <p className="eyebrow">Get in touch</p>
      <h1>Contact and directions</h1>
      <p className="lead">{intro.text}</p>
      <div className="dash2" style={{ marginTop: 20 }}>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Visit or call</h2>
            <div className="li" style={{ cursor: "default" }}>
              <span className="ico">
                <Icon name="home" />
              </span>
              <span>
                <b>{l.addressLine1}</b>
                <small>{[l.addressLine2, `${l.town} ${l.eircode}`].filter(Boolean).join(", ")}</small>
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
              note="Other days are subject to appointment availability. For emergencies call 112 or 999."
            />
            {closures.length ? (
              <div className="note" style={{ marginTop: 12, marginBottom: 0 }}>
                <b>Upcoming closures:</b>{" "}
                {closures
                  .map(
                    (c) =>
                      `${fmtDateStr(c.startDate)}${c.endDate !== c.startDate ? ` to ${fmtDateStr(c.endDate)}` : ""}${c.reason ? ` (${c.reason})` : ""}`,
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
            <ContactForm />
          </div>
          <MapEmbed src={mapsEmbedUrl(l)} address={addressLine(l)} directions={directionsUrl(l)} />
          <Reviews reviews={reviews} />
        </div>
      </div>
    </section>
  );
}
