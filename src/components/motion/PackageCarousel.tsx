import Link from "next/link";
import { GROUPS, inGroup } from "@/content/packages";
import { PHOTOS, pxImg } from "@/lib/photos";

/** 3D effect 3: the package groups on a cylinder that turns as you scroll. */
export function PackageCarousel() {
  const groups = GROUPS.slice(0, 7);
  const step = 360 / groups.length;
  return (
    <section className="s3-carousel" data-s3 aria-label="Package groups">
      <div className="s3-stage">
        <ul
          className="s3-ring"
          style={{ ["--n" as string]: groups.length, ["--step" as string]: `${step}deg` }}
        >
          {groups.map((g, i) => {
            const n = inGroup(g.key).length;
            return (
              <li key={g.key} className="s3-face" style={{ ["--i" as string]: i }}>
                <Link href={`#${g.key}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- stock placeholder */}
                  <img {...pxImg(PHOTOS[g.photo], "(max-width: 760px) 70vw, 320px")} alt="" loading="lazy" />
                  <span className="s3-ftx">
                    <b>{g.name}</b>
                    <small>{n > 1 ? `${n} options` : "1 option"}</small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="s3-hint" aria-hidden="true">
          Scroll to turn
        </p>
      </div>
    </section>
  );
}
