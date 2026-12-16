import Link from "next/link";
import { ShieldSvg } from "@/components/site/Logo";
import { SPECIALTIES } from "@/components/home/Specialties";

export const AREAS = SPECIALTIES.filter((s) => s.key !== "more");
export { SPECIALTIES };

export const TAGLINE = "Expert care. Specialist minds. One destination.";

/** Small shield + wordmark, tinted per concept through CSS. */
export function Mark({ id }: { id: string }) {
  return (
    <Link href="/concepts" className="cx-mark" aria-label="Royal Medics">
      <span className="cx-shield">
        <ShieldSvg id={id} />
      </span>
      <span>Royal Medics</span>
    </Link>
  );
}

/**
 * Stand-in for a professional consultant portrait from the photo shoot (no stock or AI faces:
 * the client's real doctors go here). Drawn as a soft head-and-shoulders silhouette.
 */
/** Free Pexels stock photos, used only until the clinic's own photo shoot. */
const px = (id: number, w = 1400) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;
export const PHOTOS = {
  womanDoctor: px(7904416),
  womanDoctor2: px(7904463),
  manDoctor: px(5452268),
  manDoctor2: px(5722163),
  reception: px(7108284, 1800),
  receptionTeam: px(4269274, 1800),
};

export function Portrait({
  className = "",
  note = "Stock photo · replace with your consultant",
  src,
}: {
  className?: string;
  note?: string;
  src?: string;
}) {
  return (
    <figure className={`cx-portrait ${className}`}>
      <svg viewBox="0 0 400 480" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="pg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity=".09" />
            <stop offset="1" stopColor="currentColor" stopOpacity=".2" />
          </linearGradient>
        </defs>
        <ellipse cx="200" cy="170" rx="74" ry="88" fill="url(#pg)" />
        <path d="M40 480c8-108 74-170 160-170s152 62 160 170z" fill="url(#pg)" />
        <path
          d="M168 312l32 70 32-70"
          fill="none"
          stroke="currentColor"
          strokeOpacity=".18"
          strokeWidth="3"
        />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element -- remote stock placeholder */}
      {src ? <img src={src} alt="" className="cx-photo" loading="eager" /> : null}
      <figcaption>{note}</figcaption>
    </figure>
  );
}

export function Arrow() {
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

export function ConceptSwitch({ current }: { current: number }) {
  return (
    <nav className="cx-switch" aria-label="Concepts">
      <Link href="/concepts">All concepts</Link>
      {[1, 2, 3, 4].map((n) => (
        <Link key={n} href={`/concepts/${n}`} aria-current={n === current ? "page" : undefined}>
          {n}
        </Link>
      ))}
    </nav>
  );
}

/* Copy taken from the client's own brief (Dec 2026), so every concept says the same thing. */
export const TAG_A = ["Expert care.", "Specialist minds.", "One destination."] as const;
export const TAG_B = ["Consultant-led care.", "Closer to you."] as const;

export const INTRO =
  "We bring primary healthcare together with access to experienced doctors and consultants across several specialties.";

export const THREE = [
  {
    k: "01",
    t: "Comprehensive primary healthcare",
    d: "Your GP care, from everyday concerns to check-ups and ongoing conditions.",
  },
  {
    k: "02",
    t: "Experienced consultants across multiple specialties",
    d: "Cardiology, Diabetes and Endocrinology, Women’s Health, Orthopaedics, Dermatology and more.",
  },
  {
    k: "03",
    t: "Expertise under one roof",
    d: "Different areas of medical expertise, brought together in one premium, modern clinic.",
  },
] as const;

export const VIDEO_TEXT =
  "Convenient access to medical professionals by video, where clinically appropriate.";

export const FILM_TEXT =
  "A short film of our clinic’s interior and facilities, our doctors and consultants, and our approach to healthcare.";

export const BROADER = "A broader healthcare experience than a conventional GP practice.";
