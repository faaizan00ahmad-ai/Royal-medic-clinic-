import { PHOTOS as STOCK, type PhotoKey } from "@/lib/photos";

/**
 * Illustrated SVG art for services (prototype `art()`), returned as a data URI.
 * Used when a service has no uploaded photo. Served as static, immutable SVG files.
 */
const ART: Record<string, string> = {
  steth:
    '<path d="M130 46C122 96 160 98 160 124M190 46C198 96 160 98 160 124" /><circle cx="130" cy="42" r="6"/><circle cx="190" cy="42" r="6"/><circle cx="160" cy="138" r="15"/><circle cx="160" cy="138" r="5" fill="#fff"/>',
  phone:
    '<rect x="124" y="30" width="72" height="120" rx="14"/><path d="M146 44h28M152 136h16"/><path d="M212 66q20 22 0 46M226 54q30 34 0 70"/>',
  urgent:
    '<path d="M150 40h20v36h36v20h-36v36h-20V96h-36V76h36z" fill="#fff"/><circle cx="160" cy="86" r="62" opacity=".5"/>',
  drop: '<path d="M160 36C160 36 118 88 118 114a42 42 0 0 0 84 0C202 88 160 36 160 36z" fill="#fff"/><path d="M140 118a20 20 0 0 0 14 18" stroke="#1f3a2c" opacity=".5"/>',
  cert: '<rect x="118" y="30" width="84" height="116" rx="8"/><path d="M134 62h52M134 80h52M134 98h30"/><circle cx="178" cy="124" r="14"/><path d="M171 124l5 5 9-10"/>',
  heart:
    '<path d="M160 142C98 102 108 52 140 52c12 0 20 10 20 20 0-10 8-20 20-20 32 0 42 50-20 90z" fill="#fff"/><path d="M92 98h36l10-22 14 46 12-30h44" stroke="#3f6b52"/>',
  shield:
    '<path d="M160 34l50 14v40c0 32-22 52-50 64-28-12-50-32-50-64V48z" fill="#fff"/><path d="M138 92l16 16 30-34" stroke="#1f3a2c"/>',
  syringe:
    '<g transform="rotate(-32 160 90)"><rect x="120" y="74" width="76" height="32" rx="6"/><path d="M196 90h40M120 90h-24M96 76v28M136 74v10M152 74v10M168 74v10"/></g>',
  women: '<circle cx="160" cy="70" r="30"/><path d="M160 100v52M138 128h44"/>',
  men: '<circle cx="148" cy="106" r="30"/><path d="M170 84l38-38M184 46h24v24"/>',
  child:
    '<circle cx="160" cy="92" r="36"/><circle cx="128" cy="62" r="13"/><circle cx="192" cy="62" r="13"/><circle cx="148" cy="86" r="3" fill="#fff"/><circle cx="172" cy="86" r="3" fill="#fff"/><path d="M146 104q14 12 28 0"/>',
  scalpel: '<path d="M104 146L206 56"/><path d="M206 56l32-16-12 36z" fill="#fff"/><path d="M96 152l14-12"/>',
  pills:
    '<g transform="rotate(-30 150 84)"><rect x="104" y="62" width="92" height="44" rx="22"/><path d="M150 62v44"/></g><circle cx="218" cy="128" r="20"/><path d="M204 128h28"/>',
  clip: '<rect x="120" y="38" width="80" height="108" rx="8"/><rect x="142" y="30" width="36" height="16" rx="5" fill="#fff"/><path d="M136 78l6 6 10-12M164 78h22M136 106l6 6 10-12M164 106h22"/>',
  box: '<path d="M110 66l50-22 50 22v62l-50 22-50-22z"/><path d="M110 66l50 22 50-22M160 88v62"/>',
  pulse: '<path d="M64 96h58l16-44 28 88 20-60h72"/>',
  lungs:
    '<path d="M160 40v50M160 90c-10 0-20 8-30 20s-20 30-20 40c0 8 10 10 20 6s20-14 22-30M160 90c10 0 20 8 30 20s20 30 20 40c0 8-10 10-20 6s-20-14-22-30"/>',
};
// Sanctuary greens (the chosen design), so any illustration sits with the rest of the site.
const BGS: [string, string, string][] = [
  ["#1f3a2c", "#3f6b52", "#16291f"],
  ["#2f5a43", "#6f957c", "#1f3a2c"],
  ["#4d6658", "#8fa898", "#33473b"],
];
const TONE: Record<string, number> = {
  steth: 0,
  phone: 0,
  urgent: 1,
  drop: 1,
  cert: 2,
  heart: 1,
  shield: 0,
  syringe: 2,
  women: 1,
  men: 0,
  child: 2,
  scalpel: 2,
  pills: 1,
  clip: 0,
  box: 2,
  pulse: 1,
  lungs: 0,
};

const SLUG_ART: Record<string, string> = {
  "gp-consultation": "steth",
  "phone-consultation": "phone",
  "urgent-care": "urgent",
  "blood-collection": "drop",
  "sick-certificate": "cert",
  "driving-medical": "clip",
  "heart-screening": "heart",
  "chest-pain-cardiac-assessment": "heart",
  "palpitations-assessment": "pulse",
  "respiratory-assessment": "lungs",
  "endocrine-check-up": "drop",
  "womens-health": "women",
  "smear-test": "women",
  "mens-health": "men",
  "sti-screening": "shield",
  "occupational-health": "clip",
  medicals: "clip",
  "preventive-health-screening": "shield",
  "genetic-screening": "pulse",
  "premarital-couples-screening": "heart",
  "minor-surgery": "scalpel",
  dermatology: "shield",
  "mole-check": "shield",
  "blood-tests": "drop",
  "repeat-prescription": "pills",
  "mens-health-package": "men",
  "heart-screening-package": "heart",
  "fatigue-package": "pulse",
  "diabetes-check": "drop",
  "executive-health-check": "box",
  "general-consultations": "steth",
  "preventative-care": "shield",
  vaccinations: "syringe",
  "paediatric-care": "child",
};

export const ART_KEYS = Object.keys(ART);

/** Public URL of the illustration for a service slug (served by app/art/[file]/route.ts, cached forever). */
/** Prototype photos (extracted to public/images); other keys use the illustration. */
const PHOTOS = new Set(["steth", "phone", "urgent", "drop", "heart", "syringe", "pills", "child"]);

/**
 * Stock photos matched to what each service is about (demo placeholders until the clinic's own
 * photo shoot). A service's uploaded photo always wins over these.
 */
const SERVICE_PHOTO: Record<string, PhotoKey> = {
  "gp-consultation": "consult",
  "general-consultations": "consult",
  "sick-certificate": "appointment",
  "driving-medical": "bloodPressure",
  "occupational-health": "bloodPressure",
  medicals: "bloodPressure",
  "heart-screening": "heartListen",
  "chest-pain-cardiac-assessment": "cardioTest",
  "palpitations-assessment": "heartListen",
  "respiratory-assessment": "chestListen",
  "endocrine-check-up": "bpCheck",
  "womens-health": "womanConsult",
  "smear-test": "womanConsult",
  "mens-health": "manConsult",
  "sti-screening": "privateTalk",
  "premarital-couples-screening": "privateTalk",
  "genetic-screening": "reassure",
  "preventative-care": "reassure",
  dermatology: "skinCheck",
  "mole-check": "skinCheck",
  "minor-surgery": "bandage",
};

export function artFor(slug: string): string {
  const photo = SERVICE_PHOTO[slug];
  if (photo) return STOCK[photo].replace("w=1400", "w=900");
  const key = SLUG_ART[slug] ?? "steth";
  return PHOTOS.has(key) ? `/images/${key}.jpg` : `/art/${key}.svg`;
}

/** SVG markup for an art key, or null. */
export function artSvg(key: string): string | null {
  if (!ART[key]) return null;
  const [a, b, c] = BGS[TONE[key] ?? 0]!;
  let dots = "";
  for (let r = 0; r < 7; r++)
    for (let q = 0; q < 14; q++)
      dots += `<circle cx="${14 + q * 24 + (r % 2) * 12}" cy="${14 + r * 14}" r="1.4"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><radialGradient id="r" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="320" height="180" fill="url(#g)"/><g fill="#fff" opacity=".1">${dots}</g><rect x="212" y="14" width="86" height="64" rx="8" fill="#fff" opacity=".1"/><path d="M255 14v64M212 46h86" stroke="#fff" stroke-opacity=".18" stroke-width="3"/><path d="M0 132C70 112 130 150 200 132S290 112 320 124V180H0z" fill="${c}" opacity=".55"/><path d="M0 150C80 134 140 166 220 150S300 138 320 146V180H0z" fill="${c}" opacity=".8"/><ellipse cx="160" cy="165" rx="58" ry="7" fill="#000" opacity=".22"/><circle cx="160" cy="92" r="82" fill="url(#r)"/><circle cx="160" cy="92" r="66" fill="#fff" opacity=".12"/><circle cx="160" cy="92" r="66" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${ART[key]}</g></svg>`;
  return svg;
}
