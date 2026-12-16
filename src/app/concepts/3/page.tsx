import Link from "next/link";
import {
  AREAS,
  Arrow,
  BROADER,
  ConceptSwitch,
  FILM_TEXT,
  INTRO,
  Footer,
  Mark,
  PHOTOS,
  Photo,
  Portrait,
  TAG_A,
  THREE,
  VIDEO_TEXT,
} from "../shared";
import { SpecIcon } from "@/components/home/Specialties";

export const metadata = { title: "3 · Sanctuary" };

const DAYS = ["Mon", "Tue", "Wed", "Thu"];

export default function Sanctuary() {
  return (
    <div className="c3">
      <ConceptSwitch current={3} />
      <section className="c3-hero">
        <header className="c3-top">
          <Mark id="c3m" />
          <nav>
            <Link href="/services">Specialties</Link>
            <Link href="/about">About us</Link>
            <Link href="/faqs">FAQs</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <Link href="/book" className="c3-btn sm">
            Book <Arrow />
          </Link>
        </header>
        <div className="c3-grid">
          <div className="c3-copy">
            <p className="c3-eyebrow">Consultant-led · Private · Personal</p>
            <h1>
              Consultant-led care.
              <br />
              <em>Closer to you.</em>
            </h1>
            <p className="c3-sub">{INTRO}</p>
            <div className="c3-ctas">
              <Link href="/book" className="c3-btn">
                Book an appointment <Arrow />
              </Link>
              <Link href="/contact" className="c3-ghost">
                Talk to our team
              </Link>
            </div>
            <p className="c3-alt">{TAG_A.join(" ")}</p>
          </div>
          <Portrait className="c3-portrait" src={PHOTOS.womanDoctor2} />
          <div className="c3-side">
            <div className="c3-glass">
              <div className="c3-doc">
                <Photo src={PHOTOS.womanDoctor} className="av" />
                <span>
                  <strong>Video consultation</strong>
                  <small>GP or consultant</small>
                </span>
              </div>
              <p className="c3-small">Book a video visit</p>
              <div className="c3-days">
                {DAYS.map((d, i) => (
                  <Link key={d} href="/book" className={i === 1 ? "on" : undefined}>
                    {d}
                  </Link>
                ))}
              </div>
              <p className="c3-note">{VIDEO_TEXT}</p>
            </div>
            <ul className="c3-icons">
              <li>
                <SpecIcon name="plan" size={20} />
                Experienced consultants
              </li>
              <li>
                <SpecIcon name="gp" size={20} />
                Primary healthcare
              </li>
              <li>
                <SpecIcon name="video" size={20} />
                Video consultations
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="c3-terms">
        <div className="c3-split">
          <Photo src={PHOTOS.appointment} className="c3-pic" />
          <div>
            <p className="c3-eyebrow">A broader approach</p>
            <h2>Different areas of expertise, under one roof.</h2>
            <p>{BROADER}</p>
          </div>
        </div>
        <div className="c3-three">
          {THREE.map((s) => (
            <article key={s.k}>
              <span>{s.k}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="c3-areas">
        <h2>Our specialties</h2>
        <div className="c3-pills">
          {AREAS.map((a) => (
            <Link key={a.key} href={a.href}>
              <SpecIcon name={a.key} size={22} />
              {a.name}
            </Link>
          ))}
          <Link href="/services">+ Other specialist services</Link>
        </div>
        <div className="c3-film">
          <Photo src={PHOTOS.receptionTeam} className="cx-fill" />
          <span aria-hidden="true">▶</span>
          <p>
            <strong>Meet Royal Medics.</strong> {FILM_TEXT}
          </p>
        </div>
      </section>
      <Footer id="c3f" className="c3-foot" />
    </div>
  );
}
