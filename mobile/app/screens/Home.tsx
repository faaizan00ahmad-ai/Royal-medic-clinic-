import { useEffect, useState } from "react";
import { getAvailability, type Catalogue } from "../api";
import type { Nav } from "../main";
import { addDays, dateLabel, greeting, priceLabel, telHref, time, todayDublin } from "../format";
import { bookings } from "../store";
import { Icon, Shield, categoryIcon, openExternal } from "../ui";

/** First free time for a service in the next 6 weeks. */
async function nextFree(service: string): Promise<string | null> {
  let from = todayDublin();
  for (let i = 0; i < 3; i++) {
    const a = await getAvailability(service, from, 14);
    for (const d of a.days) {
      const s = a.slots[d.date]?.[0];
      if (s) return s.start;
    }
    from = addDays(from, 14);
  }
  return null;
}

export function Home({ cat, nav, refreshKey }: { cat: Catalogue; nav: Nav; refreshKey: number }) {
  const gp = cat.services.find((s) => s.slug === "gp-consultation") ?? cat.services[0];
  const [next, setNext] = useState<string | null | undefined>(undefined);
  const upcoming = bookings().find((b) => Date.parse(b.startsAt) > Date.now());
  const phone = cat.clinic.phones[0];

  useEffect(() => {
    if (!gp) return;
    let live = true;
    nextFree(gp.slug)
      .then((s) => live && setNext(s))
      .catch(() => live && setNext(null));
    return () => {
      live = false;
    };
  }, [gp, refreshKey]);

  const popular = cat.packages.filter((p) => p.popular || p.tier).slice(0, 6);
  const quick = cat.services.slice(0, 4);

  return (
    <div className="screen home">
      <section className="home-hero">
        <div className="home-head">
          <Shield size={30} />
          <div>
            <p className="eyebrow light">Royal Medics · {cat.clinic.town || "Dublin"}</p>
            <p className="hello">{greeting()}</p>
          </div>
        </div>
        <h1 className="hero-title">
          See a doctor <em>without the wait.</em>
        </h1>
        {gp ? (
          <button className="next-card" onClick={() => nav.book(gp.slug)}>
            <span className="next-icon">
              <Icon name="clock" />
            </span>
            <span className="next-text">
              <span className="next-label">Next free GP appointment</span>
              <span className="next-when">
                {next === undefined
                  ? "Checking free times…"
                  : next
                    ? `${dateLabel(next.slice(0, 10), { weekday: "long", day: "numeric", month: "short" })} · ${time(next)}`
                    : "See all free times"}
              </span>
            </span>
            <span className="next-cta">Book</span>
          </button>
        ) : null}
      </section>

      {upcoming ? (
        <section className="section">
          <button className="upcoming" onClick={() => nav.tab("appointments")}>
            <span className="up-date">
              <b>{dateLabel(upcoming.startsAt.slice(0, 10), { day: "numeric" })}</b>
              {dateLabel(upcoming.startsAt.slice(0, 10), { month: "short" })}
            </span>
            <span>
              <span className="up-label">Your next visit</span>
              <span className="up-title">{upcoming.serviceName}</span>
              <span className="up-sub">
                {time(upcoming.startsAt)} · {upcoming.doctorName}
              </span>
            </span>
            <Icon name="next" />
          </button>
        </section>
      ) : null}

      <section className="section">
        <div className="section-head">
          <h2>Book an appointment</h2>
          <button className="link" onClick={() => nav.tab("services")}>
            All services
          </button>
        </div>
        <div className="quick-grid">
          {quick.map((s) => (
            <button key={s.slug} className="quick" onClick={() => nav.book(s.slug)}>
              <span className="quick-icon">
                <Icon name={categoryIcon(s.slug)} />
              </span>
              <span className="quick-name">{s.name}</span>
              <span className="quick-meta">
                {priceLabel(s)} · {s.durationMin} min
              </span>
            </button>
          ))}
        </div>
      </section>

      {popular.length ? (
        <section className="section">
          <div className="section-head">
            <h2>Health packages</h2>
            <button className="link" onClick={() => nav.tab("services", { packages: true })}>
              See all
            </button>
          </div>
          <div className="h-scroll">
            {popular.map((p) => (
              <button key={p.slug} className="pkg-card" onClick={() => nav.pkg(p)}>
                {p.tier ? <span className={`tier ${p.tier.toLowerCase()}`}>{p.tier}</span> : null}
                <span className="pkg-name">{p.name}</span>
                <span className="pkg-tag">{p.tagline}</span>
                <span className="pkg-foot">
                  <b>{p.price}</b> · {p.duration}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="section">
        <div className="trust">
          <div>
            <Icon name="shield" />
            <span>Doctor-led care</span>
          </div>
          <div>
            <Icon name="clock" />
            <span>Evening and weekend times</span>
          </div>
          <div>
            <Icon name="check" />
            <span>Clear prices, no surprises</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="emergency">
          <Icon name="alert" />
          <div>
            <b>Medical emergency?</b>
            <p>Do not book online. Call 112 or 999 now.</p>
          </div>
          <button className="btn danger small" onClick={() => openExternal("tel:112")}>
            Call 112
          </button>
        </div>
        {phone ? (
          <button className="call-row" onClick={() => openExternal(telHref(phone))}>
            <Icon name="phone" />
            <span>
              Questions? Call the clinic <b>{phone}</b>
            </span>
          </button>
        ) : null}
      </section>
    </div>
  );
}
