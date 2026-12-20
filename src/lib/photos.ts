/**
 * Free Pexels stock photos used on the demo until the clinic's own photo shoot.
 * Never present these as Royal Medics doctors: every placement is labelled or decorative.
 */
import { PHOTO_IDS, pexelsUrl } from "./photo-ids";

export const PHOTOS = Object.fromEntries(
  Object.entries(PHOTO_IDS).map(([k, id]) => [k, pexelsUrl(id)]),
) as Record<keyof typeof PHOTO_IDS, string>;

export type PhotoKey = keyof typeof PHOTOS;

// Widths from Next.js' default deviceSizes (the image optimiser only accepts these).
const WIDTHS = [640, 828, 1200, 1920];
const QUALITY = 70;

/**
 * Responsive <img> props for a Pexels photo, served through the Vercel image optimiser
 * (/_next/image): resized to the screen, converted to AVIF or WebP (typically 60–80% smaller
 * than the stock JPEG), cached on Vercel's network close to the visitor, and loaded from the
 * site's own domain, so a slow or blocked third-party host no longer leaves blank photos.
 * `sizes` describes the rendered width, so a phone downloads ~640–828px instead of 1200–1800px.
 */
export function pxImg(url: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  if (!url.startsWith("https://images.pexels.com/")) return { src: url };
  // Ask Pexels for a large original once (the exact URL next.config.ts allows); the optimiser makes
  // every smaller size from it.
  const source = url.replace(/([?&])w=\d+/, "$1w=1920");
  const at = (w: number) => `/_next/image?url=${encodeURIComponent(source)}&w=${w}&q=${QUALITY}`;
  return { src: at(828), srcSet: WIDTHS.map((w) => `${at(w)} ${w}w`).join(", "), sizes };
}
