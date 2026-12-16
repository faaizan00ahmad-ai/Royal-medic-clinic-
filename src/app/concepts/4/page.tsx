import Link from "next/link";
import {
  AREAS,
  Arrow,
  BROADER,
  ConceptSwitch,
  FILM_TEXT,
  INTRO,
  Mark,
  PHOTOS,
  Portrait,
  THREE,
  VIDEO_TEXT,
} from "../shared";
import { SpecIcon } from "@/components/home/Specialties";

export const metadata = { title: "4 · Human" };

export default function Human() {
  return (
    <div className="c4">
      <ConceptSwitch current={4} />
      <section className="c4-hero">
        <header className="c4-top">
          <Mark id="c4m" />
          <nav>
            <Link href="/faqs">How it works</Link>
            <Link href="/services">Specialties</Link>
            <Link href="/about">About us</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <Link href="/book" className="c4-login">
            Book online
          </Link>
        </header>
        <p className="c4-mono">GP · Consultants · Video — all in one place</p>
        <h1>
          Expert care. <mark>Specialist minds.</mark>
          <br />
          One destination.
        </h1>
        <p className="c4-sub">{INTRO}</p>
        <Link href="/book" className="c4-btn">
          Book an appointment <span className="dot" aria-hidden="true" />
        </Link>

        <div className="c4-stage">
          <ul className="c4-list">
            {AREAS.map((a, i) => (
              <li key={a.key} className={i === 0 ? "on" : undefined}>
                <Link href={a.href}>
                  <SpecIcon name={a.key} size={18} />
                  {a.name}
                </Link>
              </li>
            ))}
          </ul>
          <div className="c4-orbit">
            <Portrait className="c4-portrait" src={PHOTOS.manDoctor2} />
            <div className="c4-tag blue">
              <strong>5+</strong> specialist areas
            </div>
            <div className="c4-tag yellow">
              <SpecIcon name="video" size={18} />
              <span>
                <strong>Video consultations</strong>
                {VIDEO_TEXT}
              </span>
            </div>
            <div className="c4-tag white">
              <SpecIcon name="gp" size={18} />
              <span>
                <strong>Primary healthcare</strong> GP care, every day
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="c4-why">
        <h2>
          More than a GP. <mark>{BROADER.replace(".", "")}</mark>.
        </h2>
        <div className="c4-cards">
          {THREE.map((s) => (
            <article key={s.k}>
              <span className="c4-mono">{s.k}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="c4-film">
        <div className="c4-filmframe">
          <span aria-hidden="true">▶</span>
        </div>
        <div>
          <p className="c4-mono">Meet Royal Medics</p>
          <h2>Our introductory film</h2>
          <p>{FILM_TEXT}</p>
          <Link href="/book" className="c4-btn">
            Book an appointment <Arrow />
          </Link>
        </div>
      </section>
    </div>
  );
}
