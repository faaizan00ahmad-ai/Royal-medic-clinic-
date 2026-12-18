import { PHOTOS, pxImg } from "@/lib/photos";

/** 3D effect 2, depth parallax: photos at different distances drift past the headline. */
export function DepthStory() {
  return (
    <section className="s3-depth" data-s3 aria-labelledby="ap-t">
      <div className="s3-stage">
        {/* eslint-disable @next/next/no-img-element -- stock placeholders until the clinic's photo shoot */}
        <figure className="s3-layer s3-l1">
          <img {...pxImg(PHOTOS.reassure, "(max-width: 760px) 90vw, 45vw")} alt="" loading="lazy" />
        </figure>
        <figure className="s3-layer s3-l2">
          <img {...pxImg(PHOTOS.heartListen, "(max-width: 760px) 60vw, 30vw")} alt="" loading="lazy" />
        </figure>
        <figure className="s3-layer s3-l3">
          <img {...pxImg(PHOTOS.womanConsult, "(max-width: 760px) 60vw, 30vw")} alt="" loading="lazy" />
        </figure>
        {/* eslint-enable @next/next/no-img-element */}
        <div className="s3-tint" aria-hidden="true" />
        <div className="s3-copy">
          <p className="eyebrow">A broader approach</p>
          <h2 id="ap-t">
            Different areas of expertise, <em>under one roof.</em>
          </h2>
          <p>A broader healthcare experience than a conventional GP practice.</p>
        </div>
      </div>
    </section>
  );
}
