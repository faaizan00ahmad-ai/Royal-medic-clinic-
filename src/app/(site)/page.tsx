import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/Icon";
import { HoursBlock } from "@/components/site/Hours";
import { HeroVideo } from "@/components/site/HeroVideo";
import { DayPickerCard, NextAvailableCard } from "@/components/site/NextAvailable";
import { ServiceImage } from "@/components/site/ServiceImage";
import { Reviews } from "@/components/site/Reviews";
import { addressLine, getBookableServices, getClinicHours, getContent, getDoctors, getLocation, getReviews, getSeoSettings } from "@/server/domain/content";
import { priceLabel } from "@/lib/format";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();
  return { title: { absolute: seo.defaultTitle }, description: seo.defaultDescription, alternates: { canonical: "/" } };
}

const WHY_ICONS: IconName[] = ["clock", "user", "tag", "pulse"];

export default async function HomePage() {
  const [services, doctors, hero, why, hours, location, reviews] = await Promise.all([
    getBookableServices(),
    getDoctors(),
    getContent("home.hero"),
    getContent("home.why"),
    getClinicHours(),
    getLocation(),
    getReviews(),
  ]);
  const main = services[0];
  const doctor = doctors[0];
  return (
    <>
      <div className="dash2">
        <div className="col">
          <div className="vhero">
            <Image src={hero.imageUrl || "/images/waiting.jpg"} alt="" fill priority sizes="(max-width: 860px) 100vw, 600px" style={{ objectFit: "cover", zIndex: -3 }} />
            <HeroVideo src="/images/hero-video.mp4" poster={hero.imageUrl || "/images/waiting.jpg"} />
            <div className="vin">
              <h1>{hero.title}</h1>
              <p>{hero.intro}</p>
              <Link className="btn" href="/book">
                Book now
              </Link>
            </div>
          </div>
          {main ? (
            <NextAvailableCard
              service={main.slug}
              serviceName={main.name}
              meta={`${doctor ? `with ${doctor.name} · ` : ""}${main.durationMin} min · ${priceLabel(main)}`}
            />
          ) : null}
          <div className="railwrap">
            <div className="rail rail-sm" tabIndex={0} role="region" aria-label="Services you can book online">
              {services.map((s) => (
                <Link key={s.slug} className="tile" href={`/book?service=${s.slug}`}>
                  <span className="timg" style={{ position: "relative" }}>
                    <ServiceImage slug={s.slug} imageUrl={s.imageUrl} sizes="170px" />
                  </span>
                  <span className="tbody">
                    <small>Service</small>
                    <b>{s.name}</b>
                    <span className="small price">
                      {priceLabel(s)} · {s.durationMin} min
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="col">
          {main ? (
            <DayPickerCard
              service={main.slug}
              serviceName={main.name}
              doctorName={doctor?.name ?? ""}
              priceLabel={priceLabel(main)}
              durationMin={main.durationMin}
            />
          ) : null}
          <div className="card">
            <h2 style={{ marginBottom: 8, fontSize: "1.05rem" }}>Why patients choose us</h2>
            {why.map((w, i) => (
              <div className="li" style={{ cursor: "default", marginBottom: i === why.length - 1 ? 0 : undefined }} key={w.title}>
                <span className="ico">
                  <Icon name={WHY_ICONS[i % WHY_ICONS.length]!} />
                </span>
                <span>
                  <b>{w.title}</b>
                  <small>{w.text}</small>
                </span>
              </div>
            ))}
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 8, fontSize: "1.05rem" }}>Opening hours</h2>
            <HoursBlock hours={hours} note={addressLine(location)} />
            <p style={{ margin: "8px 0 0" }}>
              <Link className="small" href="/evening-weekend-gp-waterford">
                Evening and weekend GP in Waterford
              </Link>
            </p>
          </div>
        </div>
      </div>
      <div style={{ marginTop: 18 }}>
        <Reviews reviews={reviews} />
      </div>
      <div style={{ marginTop: 18 }}>
        <div className="alert red">
          <b>Medical emergency?</b> Call <b>112</b> or <b>999</b>, or go to your nearest Emergency Department. Do not book online.
        </div>
      </div>
    </>
  );
}
