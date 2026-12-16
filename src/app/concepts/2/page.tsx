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
  VIDEO_TEXT,
} from "../shared";
import { SpecIcon } from "@/components/home/Specialties";

export const metadata = { title: "2 · Precision" };

export default function Precision() {
  return (
    <div className="c2">
      <ConceptSwitch current={2} />
      <section className="c2-hero">
        <header className="c2-top">
          <Mark id="c2m" />
          <p>Primary healthcare and consultant-led specialist care, under one roof.</p>
          <nav>
            <Link href="/about">About</Link>
            <Link href="/services">Specialties</Link>
            <Link href="/faqs">FAQs</Link>
            <Link href="/contact">Contact</Link>
          </nav>
          <Link href="/book" className="c2-btn sm">
            Book online
          </Link>
        </header>
        <div className="c2-grid">
          <div className="c2-left">
            <p className="c2-kicker">Expert care · Specialist minds · One destination</p>
            <h1>
              <span className="l1">Consultant&#8209;led</span> <em>care.</em>
              <span className="l2">Closer to you.</span>
            </h1>
            <p className="c2-sub">{INTRO}</p>
            <Link href="/book" className="c2-btn">
              Book an appointment <Arrow />
            </Link>
            <dl className="c2-stats">
              <div>
                <dt>GP</dt>
                <dd>Primary healthcare</dd>
              </div>
              <div>
                <dt>5+</dt>
                <dd>Specialist areas</dd>
              </div>
              <div>
                <dt>Video</dt>
                <dd>Consultations by video</dd>
              </div>
            </dl>
          </div>
          <Portrait className="c2-portrait" src={PHOTOS.manDoctor} />
          <div className="c2-right">
            <div className="c2-chip">
              <SpecIcon name="cardiology" size={20} />
              <span>
                <strong>Cardiology</strong>
                Heart health assessment
              </span>
            </div>
            <p className="c2-big">
              One
              <br />
              <em>destination.</em>
            </p>
          </div>
        </div>
      </section>

      <section className="c2-areas">
        <div className="c2-head">
          <h2>
            Many areas of expertise. <em>One clinic.</em>
          </h2>
          <p>{BROADER}</p>
        </div>
        <div className="c2-cards">
          {AREAS.map((a) => (
            <Link key={a.key} href={a.href} className="c2-card">
              <SpecIcon name={a.key} size={28} />
              <h3>{a.name}</h3>
              <p>{a.text}</p>
              <span className="go">
                <Arrow />
              </span>
            </Link>
          ))}
          <Link href="/services" className="c2-card dark">
            <h3>Other specialist services</h3>
            <p>Ask us about the full range.</p>
            <span className="go">
              <Arrow />
            </span>
          </Link>
        </div>
      </section>

      <section className="c2-inside">
        <Photo src={PHOTOS.consult} className="c2-pic-a" label="Experienced doctors and consultants" />
        <Photo src={PHOTOS.reception} className="c2-pic-b" label="A premium, modern clinic" />
      </section>

      <section className="c2-band">
        <div>
          <p className="c2-kicker light">Video consultations</p>
          <h2>
            See a doctor <em>from home.</em>
          </h2>
          <p>{VIDEO_TEXT}</p>
          <Link href="/contact" className="c2-btn light">
            Ask about video consultations <Arrow />
          </Link>
        </div>
        <div className="c2-film">
          <Photo src={PHOTOS.videoCall} className="cx-fill" />
          <span aria-hidden="true">▶</span>
          <p>{FILM_TEXT}</p>
        </div>
      </section>
      <Footer id="c2f" className="c2-foot" />
    </div>
  );
}
