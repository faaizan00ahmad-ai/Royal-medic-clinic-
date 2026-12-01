import Image from "next/image";
import { preload } from "react-dom";

const W = [640, 960, 1280];
const set = (ext: string) => W.map((w) => `/media/hero-poster-${w}.${ext} ${w}w`).join(", ");
export const POSTER_FALLBACK = "/media/hero-poster.jpg";

/**
 * The hero's LCP image. The default poster is pre-sized static AVIF/WebP (5–15 KB, no
 * on-demand optimisation), preloaded with high priority. An admin-set hero image goes
 * through next/image instead.
 */
export function HeroPoster({ imageUrl }: { imageUrl?: string }) {
  if (imageUrl) return <Image src={imageUrl} alt="" fill priority sizes="100vw" className="fposter" />;
  preload("/media/hero-poster-1280.avif", {
    as: "image",
    type: "image/avif",
    imageSrcSet: set("avif"),
    imageSizes: "100vw",
    fetchPriority: "high",
  });
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes="100vw" />
      <source type="image/webp" srcSet={set("webp")} sizes="100vw" />
      {/* Static pre-sized poster: next/image would add on-demand encoding latency to the LCP. */}
      <img
        className="fposter"
        src={POSTER_FALLBACK}
        alt=""
        width={1280}
        height={720}
        fetchPriority="high"
        decoding="sync"
      />
    </picture>
  );
}
