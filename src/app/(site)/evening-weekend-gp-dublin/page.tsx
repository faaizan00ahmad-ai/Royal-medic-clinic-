import type { Metadata } from "next";
import Link from "next/link";
import { HoursBlock } from "@/components/site/Hours";
import { NextAvailableCard } from "@/components/site/NextAvailable";
import {
  addressLine,
  addressPending,
  getBookableServices,
  getClinicHours,
  getDoctors,
  getLocation,
} from "@/server/domain/content";
import { priceLabel, telHref } from "@/lib/format";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const l = await getLocation();
  return {
    title: { absolute: "Evening & Weekend GP Dublin · Fri & Sat to 10pm" },
    description: `Need a GP after work? Royal Medics in Dublin runs Friday and Saturday evening clinics until 10pm. Book online or call ${l.phones[0] ?? ""}.`,
    alternates: { canonical: "/evening-weekend-gp-dublin" },
  };
}

export default async function EveningPage() {
  const [services, hours, location, doctors] = await Promise.all([
    getBookableServices(),
    getClinicHours(),
    getLocation(),
    getDoctors(),
  ]);
  const gp = services.find((s) => s.slug === "gp-consultation") ?? services[0];
  const urgent = services.find((s) => s.slug === "urgent-care");
  const phone = location.phones[0] ?? "";
  return (
    <section className="sec">
      <p className="eyebrow">After work and at weekends</p>
      <h1>Evening and weekend GP in Dublin</h1>
      <p className="lead">
        Can&apos;t get to a GP during the working day? We run{" "}
        <b>Friday and Saturday evening clinics until 10pm</b> in Dublin, with GPs and consultants on one team.
        Prices are shown before you book (weekend rates are on the <Link href="/prices">prices page</Link>),
        and you can book online in a few minutes.
      </p>
      <div className="row quickacts">
        <Link className="btn" href={gp ? `/book?service=${gp.slug}` : "/book"}>
          Book an evening appointment{gp ? ` · ${priceLabel(gp)}` : ""}
        </Link>
        {phone ? (
          <a className="btn ghost" href={telHref(phone)}>
            Call {phone}
          </a>
        ) : null}
      </div>
      <div className="dash2" style={{ marginTop: 20 }}>
        <div className="col">
          {gp ? (
            <NextAvailableCard
              service={gp.slug}
              serviceName={gp.name}
              meta={`${doctors[0] ? `with ${doctors[0].name} · ` : ""}${gp.durationMin} min · ${priceLabel(gp)}`}
            />
          ) : null}
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>What you can book in the evening</h2>
            <ul className="ticks">
              {services.map((s) => (
                <li key={s.slug}>
                  <Link href={`/services/${s.slug}`}>{s.name}</Link> · {priceLabel(s)}
                </li>
              ))}
            </ul>
            {urgent ? (
              <p className="small mut">
                Problems that need a doctor today but are not life-threatening? Book{" "}
                <Link href="/services/urgent-care">urgent care</Link>.
              </p>
            ) : null}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Opening hours</h2>
            <HoursBlock hours={hours} />
          </div>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Find us</h2>
            <p className="mut small">
              {addressPending(location)
                ? "We are finalising our Dublin premises. The full address and directions will be published here soon."
                : `${addressLine(location)}.`}
            </p>
            <div className="row">
              <Link className="btn" href="/book">
                Book online
              </Link>
              <a className="btn ghost" href={telHref(phone)}>
                Call {phone}
              </a>
            </div>
          </div>
          <div className="alert red">
            <b>Not an emergency service.</b> For severe chest pain, difficulty breathing, stroke symptoms or
            heavy bleeding call 112 or 999. Outside our hours, contact your local out-of-hours GP service.
          </div>
        </div>
      </div>
    </section>
  );
}
