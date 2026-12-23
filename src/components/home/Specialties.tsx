import Link from "next/link";

/**
 * Specialist areas named by the clinic (Dr Siddig, Dec 2026). Each links to the closest live
 * service page, or to the contact form where nothing is bookable online yet. Before launch,
 * every area must match a confirmed consultant arrangement (see the launch checklist).
 */
export const SPECIALTIES = [
  {
    key: "cardiology",
    name: "Cardiology",
    text: "Heart health assessment and screening.",
    href: "/services/heart-screening",
  },
  {
    key: "endocrine",
    name: "Diabetes & Endocrinology",
    text: "Diabetes, thyroid and hormone care.",
    href: "/services/endocrine-check-up",
  },
  {
    key: "women",
    name: "Women's Health",
    text: "Care and screening at every stage of life.",
    href: "/services/womens-health",
  },
  {
    key: "ortho",
    name: "Orthopaedics",
    text: "Bone, joint and muscle problems.",
    href: "/contact",
  },
  {
    key: "derm",
    name: "Dermatology",
    text: "Skin, mole and hair concerns.",
    href: "/services/dermatology",
  },
  {
    key: "more",
    name: "More specialties",
    text: "Ask us about other specialist services.",
    href: "/services",
  },
] as const;

type Key = (typeof SPECIALTIES)[number]["key"] | "gp" | "video" | "joined" | "plan";

const ICONS: Record<Key, React.ReactNode> = {
  cardiology: (
    <>
      <path d="M20.8 8.6a5 5 0 0 0-8.8-3.2A5 5 0 0 0 3.2 8.6c0 5.4 8.8 11 8.8 11s8.8-5.6 8.8-11z" />
      <path d="M3.6 12h4.2l1.8-2.6 2.8 5.2 1.8-2.6h6.2" />
    </>
  ),
  endocrine: (
    <>
      <path d="M12 3s6 6.4 6 10.4a6 6 0 0 1-12 0C6 9.4 12 3 12 3z" />
      <path d="M9.6 14.2h4.8M12 11.8v4.8" />
    </>
  ),
  women: (
    <>
      <circle cx="12" cy="9" r="5.2" />
      <path d="M12 14.2V21M8.8 18h6.4" />
    </>
  ),
  ortho: (
    <>
      <path d="M8.2 15.8l7.6-7.6" />
      <circle cx="5.8" cy="16.4" r="2.1" />
      <circle cx="7.6" cy="18.2" r="2.1" />
      <circle cx="16.4" cy="5.8" r="2.1" />
      <circle cx="18.2" cy="7.6" r="2.1" />
    </>
  ),
  derm: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.3 15.3L21 21" />
      <circle cx="10.5" cy="10.5" r="1.8" />
    </>
  ),
  more: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  gp: (
    <>
      <path d="M6 3v6a4 4 0 0 0 8 0V3" />
      <path d="M10 13v2.5a5 5 0 0 0 10 0V13" />
      <circle cx="20" cy="11" r="2" />
    </>
  ),
  video: (
    <>
      <rect x="2.5" y="6" width="13.5" height="12" rx="2.5" />
      <path d="M16 10.2l5.5-3.2v10l-5.5-3.2z" />
    </>
  ),
  plan: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 3h6v3H9zM8.5 13l2.2 2.2 4.6-4.6" />
    </>
  ),
  joined: (
    <>
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="18" cy="18" r="3" />
      <path d="M8.7 10.6l6.6-3.2M8.7 13.4l6.6 3.2" />
    </>
  ),
};

export function SpecIcon({ name, size = 26 }: { name: Key; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

export function SpecialtyGrid() {
  return (
    <ul className="spgrid">
      {SPECIALTIES.map((s) => (
        <li key={s.key}>
          <Link className="sptile" href={s.href}>
            <span className="spico">
              <SpecIcon name={s.key} />
            </span>
            <span className="sptext">
              <b>{s.name}</b>
              <small>{s.text}</small>
            </span>
            <span className="sparrow" aria-hidden="true">
              →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
