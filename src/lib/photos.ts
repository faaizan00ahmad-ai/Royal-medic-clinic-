/**
 * Free Pexels stock photos used on the demo until the clinic's own photo shoot.
 * Never present these as Royal Medics doctors: every placement is labelled or decorative.
 */
const px = (id: number, w = 1400) =>
  `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=${w}`;

export const PHOTOS = {
  womanDoctor: px(7904416),
  womanDoctor2: px(7904463),
  manDoctor: px(5452268),
  manDoctor2: px(5722163),
  reception: px(7108284, 1800),
  receptionTeam: px(4269274, 1800),
  consult: px(7579831),
  consultRoom: px(7108327),
  appointment: px(7108319),
  videoCall: px(7195091),
  videoCall2: px(7195424),
  // Section-matched photos (each chosen for the message of its section, not as decoration).
  reassure: px(6129446), // doctor comforting a patient: "you are looked after"
  bloodPressure: px(7108334), // health check in a calm consulting room (same shoot as consultRoom)
  bpCheck: px(5215000), // blood pressure being taken
  heartListen: px(5214992), // doctor listening to a woman's heart
  cardioTest: px(8460228), // cardiologist with a patient during a heart test
  womanConsult: px(7579823), // female doctor talking with a woman patient
  manConsult: px(6129444), // male doctor going through results with a man
  privateTalk: px(4266948), // one-to-one, discreet conversation
  skinCheck: px(7446661), // doctor examining a mole
  bandage: px(5721552), // clinician dressing a hand injury
  infusion: px(6753445), // supervised IV drip
  chestListen: px(5215016), // doctor listening to a man's chest
} as const;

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
  // Ask Pexels for a large original once; the optimiser makes every smaller size from it.
  const source = url.replace(/([?&])w=\d+/, "$1w=1920");
  const at = (w: number) => `/_next/image?url=${encodeURIComponent(source)}&w=${w}&q=${QUALITY}`;
  return { src: at(828), srcSet: WIDTHS.map((w) => `${at(w)} ${w}w`).join(", "), sizes };
}
