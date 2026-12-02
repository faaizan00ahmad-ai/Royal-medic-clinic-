/** Money (integer cents, EUR), Eircode and phone helpers. Isomorphic. */

export function formatEuro(cents: number): string {
  const euros = cents / 100;
  return Number.isInteger(euros) ? `€${euros}` : `€${euros.toFixed(2)}`;
}

/** Display price for a service: override text, exact price, or a fallback. */
export function priceLabel(s: { priceCents: number | null; priceText: string | null }): string {
  if (s.priceText) return s.priceText;
  if (s.priceCents !== null) return formatEuro(s.priceCents);
  return "See pricing";
}

/** "From €30" style prices: the online/base amount is a minimum, the clinic confirms the final fee. */
export function isFromPrice(priceText: string | null | undefined): boolean {
  return /^\s*from\b/i.test(priceText ?? "");
}

/** Persona 6: name the card the patient actually declared (entitlements differ). */
export function coverLabel(cover: string | null | undefined): string {
  return cover === "GP_VISIT_CARD" ? "GP visit card" : "Medical card";
}

/**
 * Payment line for confirmations and emails. "From" prices say the final fee is confirmed at the
 * clinic; the online charge is never more than the base price.
 */
export function paymentLine(a: {
  paymentStatus: string;
  priceCents: number;
  priceText?: string | null;
  medicalCardDeclared?: boolean;
  coverType?: string | null;
}): string {
  const euro = formatEuro(a.priceCents);
  const from = isFromPrice(a.priceText);
  switch (a.paymentStatus) {
    case "PAID":
      return from
        ? `${euro} paid online (from ${euro}; the final fee is confirmed at the clinic)`
        : `${euro} paid online`;
    case "NOT_REQUIRED":
      return "Nothing to pay online";
    case "REFUNDED":
      return "Your online payment has been refunded to the same card (5 to 10 days).";
    case "PARTIALLY_REFUNDED":
      return "Part of your online payment has been refunded to the same card.";
    default:
      if (a.medicalCardDeclared) return `${coverLabel(a.coverType)}: the clinic will confirm the fee`;
      if (a.priceCents <= 0) return "Nothing to pay online";
      return from
        ? `From ${euro} to pay at the clinic; the final fee is confirmed at the clinic`
        : `${euro} to pay at the clinic`;
  }
}

/** Parse "60", "60.50", "€60" into cents; null if invalid. */
export function parseEuroToCents(input: string): number | null {
  const t = input.replace(/[€\s,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

const EIRCODE_RE = /^([AC-FHKNPRTV-Y]\d{2}|D6W)\s?([0-9AC-FHKNPRTV-Y]{4})$/;

/** The 139 Eircode routing keys (first three characters) in use in Ireland. */
export const EIRCODE_ROUTING_KEYS: ReadonlySet<string> = new Set(
  (
    "A41 A42 A45 A63 A67 A75 A81 A82 A83 A84 A85 A86 A91 A92 A94 A96 A98 C15 " +
    "D01 D02 D03 D04 D05 D06 D07 D08 D09 D10 D11 D12 D13 D14 D15 D16 D17 D18 D20 D22 D24 D6W " +
    "E21 E25 E32 E34 E41 E45 E53 E91 F12 F23 F26 F28 F31 F35 F42 F45 F52 F56 F91 F92 F93 F94 " +
    "H12 H14 H16 H18 H23 H53 H54 H62 H65 H71 H91 K32 K34 K36 K45 K56 K67 K78 N37 N39 N41 N91 " +
    "P12 P14 P17 P24 P25 P31 P32 P36 P43 P47 P51 P56 P61 P67 P72 P75 P81 P85 " +
    "R14 R21 R32 R35 R42 R45 R51 R56 R93 R95 T12 T23 T34 T45 T56 " +
    "V14 V15 V23 V31 V35 V42 V92 V93 V94 V95 W12 W23 W34 W91 X35 X42 X91 Y14 Y21 Y25 Y34 Y35"
  ).split(" "),
);

function eircodeParts(input: string): [string, string] | null {
  const m = EIRCODE_RE.exec(input.trim().toUpperCase().replace(/\s+/g, " "));
  return m ? [m[1]!, m[2]!] : null;
}

/** Irish Eircode, normalised as "X91 W68E"; null if the format or routing key is invalid. */
export function normaliseEircode(input: string): string | null {
  const p = eircodeParts(input);
  return p && EIRCODE_ROUTING_KEYS.has(p[0]) ? `${p[0]} ${p[1]}` : null;
}

/** Patient-facing reason an Eircode was rejected, or null if it is valid. */
export function eircodeProblem(input: string): string | null {
  if (!input.trim()) return "Enter your Eircode, e.g. X91 W68E";
  const p = eircodeParts(input);
  if (!p) return "An Eircode is 7 characters, e.g. X91 W68E. Please check it.";
  if (!EIRCODE_ROUTING_KEYS.has(p[0]))
    return `${p[0]} is not an Irish Eircode area. Please check the first 3 characters.`;
  return null;
}

/**
 * Phone to E.164 with an Irish default. Accepts "086 123 4567", "+353 86 123 4567",
 * "00353861234567", "051 876531". Returns null if implausible.
 */
export function normalisePhone(input: string): string | null {
  let s = input.trim().replace(/[\s().-]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (s.startsWith("+")) {
    if (!/^\+\d{8,15}$/.test(s)) return null;
    if (s.startsWith("+3530")) s = `+353${s.slice(5)}`;
    return s;
  }
  if (/^0\d{6,10}$/.test(s)) return `+353${s.slice(1)}`;
  return null;
}

/** "+353861234567" -> "086 123 4567" for display. */
export function displayPhone(e164: string): string {
  if (!e164.startsWith("+353")) return e164;
  const n = `0${e164.slice(4)}`;
  if (n.startsWith("08") && n.length === 10) return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  return n;
}

/** tel: href from a display number. */
export function telHref(display: string): string {
  return `tel:${normalisePhone(display) ?? display.replace(/\s/g, "")}`;
}

/** Initials for avatars ("Dr Khalid Siddig" -> "KS"). */
export function initials(name: string): string {
  return name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((x) => x[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** CSV cell with formula-injection guard (prototype csvCell). */
export function csvCell(v: unknown): string {
  let t =
    v === null || v === undefined
      ? ""
      : typeof v === "string"
        ? v
        : typeof v === "number" || typeof v === "boolean"
          ? String(v)
          : v instanceof Date
            ? v.toISOString()
            : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}

export function csvRows(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/** URL slug from a name. */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
