import Link from "next/link";

/** Royal Medics shield lockup (from the approved prototype). */
export function ShieldSvg({ id = "cp" }: { id?: string }) {
  return (
    <svg viewBox="0 0 100 120" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={id}>
          <path d="M50 9 L85 17 V60 C85 83 68 98 50 108 C32 98 15 83 15 60 V17 Z" />
        </clipPath>
      </defs>
      <path d="M50 3 L91 13 V61 C91 87 71 105 50 116 C29 105 9 87 9 61 V13 Z" fill="#a9abb0" />
      <g clipPath={`url(#${id})`}>
        <rect width="100" height="120" fill="#17335b" />
        <path d="M0 66 Q50 58 100 66 V120 H0Z" fill="#9b1c2b" />
      </g>
      <path
        d="M21 46 H35 L39 38 L44 56 L49 31 L53 46 H61"
        fill="none"
        stroke="#fff"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M63 20 C63 32 69 32 69 40 M73 20 C73 32 69 32 69 40 M69 40 V54 C69 66 49 64 49 74"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="63" cy="18" r="2.4" fill="#fff" />
      <circle cx="73" cy="18" r="2.4" fill="#fff" />
      <circle cx="49" cy="79" r="6" fill="none" stroke="#fff" strokeWidth="2.5" />
      <circle cx="49" cy="79" r="2" fill="#fff" />
    </svg>
  );
}

export function Logo({ href = "/", tag, clipId }: { href?: string; tag?: string; clipId?: string }) {
  // The accessible name comes from the visible words ("ROYAL MEDICS"), plus "home" for screen readers,
  // so voice-control users can say what they see (WCAG 2.5.3 Label in Name).
  return (
    <Link className="lockup" href={href}>
      <ShieldSvg id={clipId} />
      <span className="lt">
        <span className="r1">ROYAL</span> <span className="r2">MEDICS</span>
      </span>
      {tag ? <em>{tag}</em> : null}
      <span className="sr-only">, home</span>
    </Link>
  );
}
