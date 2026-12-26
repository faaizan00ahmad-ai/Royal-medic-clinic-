/**
 * "Did you mean …?" for common email domain typos (gmial.com, hotmail.co, gmail.con).
 * Only suggests; never changes what the patient typed. Isomorphic.
 */
const DOMAINS = [
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.co.uk",
  "outlook.com",
  "outlook.ie",
  "live.com",
  "live.ie",
  "yahoo.com",
  "yahoo.co.uk",
  "yahoo.ie",
  "icloud.com",
  "me.com",
  "eircom.net",
  "aol.com",
  "protonmail.com",
  "proton.me",
];

/** Common mistyped endings for any domain. */
const TLD_FIXES: [RegExp, string][] = [
  [/\.(con|cpm|cim|comm|vom|xom|co,|cm|om)$/, ".com"],
  [/\.(i\.e|ei)$/, ".ie"],
  [/\.(nett|nte)$/, ".net"],
];

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length]!;
}

export function suggestEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (DOMAINS.includes(domain)) return null;
  let best: string | null = null;
  let bestD = 3;
  for (const d of DOMAINS) {
    const dist = distance(domain, d);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  // One or two typing slips from a well-known provider.
  if (best && bestD <= (domain.length > 6 ? 2 : 1)) return `${local}@${best}`;
  for (const [re, fix] of TLD_FIXES) if (re.test(domain)) return `${local}@${domain.replace(re, fix)}`;
  return null;
}
