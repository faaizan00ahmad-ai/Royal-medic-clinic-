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

/** Irish Eircode, normalised as "X91 W68E"; null if invalid. */
export function normaliseEircode(input: string): string | null {
  const m = EIRCODE_RE.exec(input.trim().toUpperCase().replace(/\s+/g, " "));
  return m ? `${m[1]} ${m[2]}` : null;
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
