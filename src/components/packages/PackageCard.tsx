import Link from "next/link";
import type { Pkg } from "@/content/packages";

/** Package card used on the packages page, the home page and "related" lists. */
export function PackageCard({ p }: { p: Pkg }) {
  return (
    <li className={`pk-card${p.popular ? " pop" : ""}`} data-tilt>
      <Link href={`/packages/${p.slug}`}>
        {p.popular ? <span className="pk-badge">Most popular</span> : null}
        {p.tier ? <span className="pk-tier">{p.tier}</span> : null}
        <h3>{p.name}</h3>
        <p>{p.summary}</p>
        <span className="pk-meta">
          <b>{p.price}</b>
          <span>{p.duration}</span>
        </span>
        <span className="pk-more">
          See full details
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
        </span>
      </Link>
    </li>
  );
}

export function Tick() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
