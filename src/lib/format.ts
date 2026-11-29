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
