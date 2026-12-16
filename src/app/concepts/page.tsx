import Link from "next/link";
import { Arrow } from "./shared";

export const metadata = { title: "Homepage concepts" };

const LIST = [
  {
    n: 1,
    name: "Atelier",
    look: "Warm cream, fine serif capitals, calm and editorial.",
    tag: "Expert care. Specialist minds. One destination.",
  },
  {
    n: 2,
    name: "Precision",
    look: "Crisp white, bold type with an italic accent, clinical and sharp.",
    tag: "Consultant-led care. Closer to you.",
  },
  {
    n: 3,
    name: "Sanctuary",
    look: "Soft sage and glass cards, gentle and reassuring.",
    tag: "Consultant-led care. Closer to you.",
  },
  {
    n: 4,
    name: "Human",
    look: "Cream with a bright highlight, modern and energetic.",
    tag: "Expert care. Specialist minds. One destination.",
  },
];

export default function Concepts() {
  return (
    <main className="cx-index">
      <p className="cx-index-eyebrow">Royal Medics · homepage concepts for approval</p>
      <h1>Four directions. One clear message.</h1>
      <p className="cx-index-lead">
        Each concept uses the same words from the brief. Only the look changes. Photos are placeholders for
        the professional shoot.
      </p>
      <ol className="cx-index-grid">
        {LIST.map((c) => (
          <li key={c.n}>
            <Link href={`/concepts/${c.n}`} className={`cx-index-card t${c.n}`}>
              <span className="num">0{c.n}</span>
              <strong>{c.name}</strong>
              <span>{c.look}</span>
              <em>“{c.tag}”</em>
              <span className="go">
                Open concept <Arrow />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
