/**
 * Client update, 21 Dec 2026: the clinic is moving to Dublin (premises still being agreed), the
 * site presents the wider medical team, and prices follow the client's Dublin price comparison.
 *
 * Databases seeded earlier still hold the old Waterford text and prices. Like the STI update in
 * run.ts, each change is made only while the field still holds the old seed value, so anything an
 * admin has edited since is left alone. Safe to run on every deploy.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Prisma, PrismaClient } from "../../src/generated/prisma/client";

const { textPairs } = JSON.parse(
  readFileSync(join(process.cwd(), "prisma", "seed", "data", "dublin-2026-12.json"), "utf8"),
) as { textPairs: [string, string][] };

/** Replace every old pair still present in a string; returns the input when nothing matched. */
export function applyTextPairs(text: string): string {
  let out = text;
  for (const [from, to] of textPairs) out = out.split(from).join(to);
  return out;
}

/** Same, inside any JSON value (content blocks, service FAQs). */
function applyJson(value: Prisma.JsonValue): Prisma.JsonValue {
  if (typeof value === "string") return applyTextPairs(value);
  if (Array.isArray(value)) return value.map(applyJson);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, applyJson(v ?? null)]));
  return value;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Old seed price -> new price, per service slug (client's Dublin price comparison). */
export const PRICE_CHANGES: {
  slug: string;
  from: { priceCents: number | null; priceText: string | null };
  to: { priceCents: number | null; priceText: string | null };
}[] = [
  {
    slug: "gp-consultation",
    from: { priceCents: 6000, priceText: null },
    to: { priceCents: 6500, priceText: null },
  },
  {
    slug: "phone-consultation",
    from: { priceCents: 6000, priceText: null },
    to: { priceCents: 5000, priceText: null },
  },
  {
    slug: "urgent-care",
    from: { priceCents: 7000, priceText: null },
    to: { priceCents: 8000, priceText: null },
  },
  {
    slug: "blood-collection",
    from: { priceCents: 3000, priceText: "From €30" },
    to: { priceCents: 4000, priceText: "From €40" },
  },
  {
    slug: "blood-tests",
    from: { priceCents: 3000, priceText: "From €30" },
    to: { priceCents: 4000, priceText: "From €40" },
  },
  {
    slug: "sick-certificate",
    from: { priceCents: 6000, priceText: null },
    to: { priceCents: 3000, priceText: null },
  },
  {
    slug: "repeat-prescription",
    from: { priceCents: null, priceText: "Contact us" },
    to: { priceCents: 2500, priceText: null },
  },
  {
    slug: "sti-screening",
    from: { priceCents: null, priceText: "€250" },
    to: { priceCents: null, priceText: "€180" },
  },
];

const OLD_ACCESS =
  "We are on the first floor, above Careline Pharmacy, on pedestrianised Barronstrand Street in the city centre.";
export const DUBLIN_ACCESSIBILITY =
  "Our Dublin clinic address, with directions, parking and access details, will be published here before we open. If you need help with access, please phone us and we will make arrangements.";

export async function applyDublinUpdate(db: PrismaClient, log: (m: string) => void): Promise<void> {
  let changed = 0;

  // Location: Waterford address -> Dublin, address to be confirmed.
  const loc = await db.location.findFirst({
    where: { addressLine2: "29 Barronstrand Street", town: "Waterford" },
  });
  if (loc) {
    await db.location.update({
      where: { id: loc.id },
      data: {
        addressLine1: "Clinic address to be confirmed",
        addressLine2: null,
        town: "Dublin",
        county: "Co. Dublin",
        eircode: "",
        lat: null,
        lng: null,
        ...(loc.accessibility.startsWith(OLD_ACCESS) ? { accessibility: DUBLIN_ACCESSIBILITY } : {}),
      },
    });
    changed++;
  }

  // Prices.
  for (const c of PRICE_CHANGES) {
    const s = await db.service.findUnique({ where: { slug: c.slug } });
    if (s && s.priceCents === c.from.priceCents && s.priceText === c.from.priceText) {
      await db.service.update({ where: { id: s.id }, data: c.to });
      changed++;
    }
  }

  // Text in services, FAQs, content blocks and email templates.
  for (const s of await db.service.findMany()) {
    const data: Prisma.ServiceUpdateInput = {};
    const body = applyTextPairs(s.body);
    if (body !== s.body) data.body = body;
    if (s.seoTitle) {
      const t = applyTextPairs(s.seoTitle);
      if (t !== s.seoTitle) data.seoTitle = t;
    }
    if (s.faqs !== null) {
      const f = applyJson(s.faqs);
      if (!same(f, s.faqs)) data.faqs = f as Prisma.InputJsonValue;
    }
    if (Object.keys(data).length) {
      await db.service.update({ where: { id: s.id }, data });
      changed++;
    }
  }
  for (const f of await db.faq.findMany()) {
    const answer = applyTextPairs(f.answer);
    if (answer !== f.answer) {
      await db.faq.update({ where: { id: f.id }, data: { answer } });
      changed++;
    }
  }
  for (const b of await db.contentBlock.findMany()) {
    const value = applyJson(b.value);
    if (!same(value, b.value)) {
      await db.contentBlock.update({
        where: { key_locale: { key: b.key, locale: b.locale } },
        data: { value: value as Prisma.InputJsonValue },
      });
      changed++;
    }
  }
  for (const t of await db.messageTemplate.findMany()) {
    const body = applyTextPairs(t.body);
    if (body !== t.body) {
      await db.messageTemplate.update({
        where: { kind_channel_locale: { kind: t.kind, channel: t.channel, locale: t.locale } },
        data: { body },
      });
      changed++;
    }
  }
  if (changed) log(`Dublin update: ${changed} record(s) updated`);
}
