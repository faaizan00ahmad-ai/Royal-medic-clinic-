import Link from "next/link";
import {
  AREAS,
  ConceptSwitch,
  FILM_TEXT,
  INTRO,
  Footer,
  Mark,
  PHOTOS,
  Photo,
  TAG_A,
  THREE,
  VIDEO_TEXT,
} from "../shared";

export const metadata = { title: "1 · Atelier" };

export default function Atelier() {
  return (
    <div className="c1">
      <ConceptSwitch current={1} />
      <section className="c1-hero">
        {/* eslint-disable-next-line @next/next/no-img-element -- remote stock placeholder */}
        <img src={PHOTOS.womanDoctor} alt="" className="c1-bg" />
        <header className="c1-top">
          <div className="c1-pills">
            <Link href="/contact">Contact us</Link>
            <Link href="/book">Book online</Link>
          </div>
          <Mark id="c1m" />
          <Link href="/services" className="c1-menu">
            <span aria-hidden="true">☰</span>
            Menu
          </Link>
        </header>
        <div className="c1-copy">
          <p className="c1-eyebrow">Primary care · Consultant-led specialist care</p>
          <h1>
            {TAG_A.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </h1>
          <p className="c1-sub">{INTRO}</p>
          <Link href="/book" className="c1-btn">
            Book an appointment
          </Link>
        </div>
        <aside className="c1-float">
          <Photo src={PHOTOS.videoCall} className="c1-thumb" />
          <strong>Video consultations</strong>
          <span>{VIDEO_TEXT}</span>
          <Link href="/contact">Ask about video</Link>
        </aside>
      </section>

      <section className="c1-practice">
        <Photo src={PHOTOS.consultRoom} className="c1-arch" />
        <div>
          <p className="c1-eyebrow">More than a GP practice</p>
          <p className="c1-lead">
            A premium, modern and accessible medical centre, where you benefit from the expertise of
            experienced doctors and consultants.
          </p>
          <Link href="/about" className="c1-btn">
            About our clinic
          </Link>
        </div>
      </section>

      <section className="c1-areas">
        <h2>Areas of expertise</h2>
        <ul>
          {AREAS.map((a, i) => (
            <li key={a.key}>
              <Link href={a.href}>
                <span className="n">{String(i + 1).padStart(2, "0")}</span>
                <span className="t">{a.name}</span>
                <span className="d">{a.text}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/services" className="c1-link">
          Other specialist services
        </Link>
      </section>

      <section className="c1-exp">
        <h2>The Royal Medics experience</h2>
        <div className="c1-three">
          {THREE.map((s) => (
            <article key={s.k}>
              <span>{s.k}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="c1-film">
        <div className="c1-filmframe">
          <Photo src={PHOTOS.reception} className="cx-fill" />
          <span className="c1-play" aria-hidden="true">
            ▶
          </span>
        </div>
        <div>
          <p className="c1-eyebrow">Meet Royal Medics</p>
          <h2>Introductory film</h2>
          <p>{FILM_TEXT}</p>
        </div>
      </section>

      <Footer id="c1f" className="c1-foot" />
    </div>
  );
}
