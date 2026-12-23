import { describe, expect, it } from "vitest";
import { applyTextPairs, PRICE_CHANGES } from "../../prisma/seed/dublin-update";
import { SERVICES, FAQS } from "../../prisma/seed/catalogue";
import { CONTENT_DEFAULTS } from "../../src/lib/content";
import { DEFAULT_TEMPLATES } from "../../src/lib/emailTemplates";
import { PACKAGES } from "../../src/content/packages";

const OLD_PLACE = /Waterford|Barronstrand|Careline|X91 W68E/;

describe("Dublin update (client, 21 Dec 2026)", () => {
  it("new seed text no longer names Waterford", () => {
    expect(JSON.stringify(CONTENT_DEFAULTS)).not.toMatch(OLD_PLACE);
    expect(JSON.stringify(DEFAULT_TEMPLATES)).not.toMatch(OLD_PLACE);
    expect(JSON.stringify(SERVICES)).not.toMatch(OLD_PLACE);
    expect(JSON.stringify(FAQS)).not.toMatch(OLD_PLACE);
  });

  it("rewrites old database text to the new wording, and leaves other text alone", () => {
    expect(
      applyTextPairs(
        "Find us in Waterford city centre, on the first floor above Careline Pharmacy on Barronstrand Street.",
      ),
    ).not.toMatch(OLD_PLACE);
    expect(applyTextPairs("A GP consultation is €60. Every service shows its price")).toContain("€65");
    expect(applyTextPairs("Text the admin wrote")).toBe("Text the admin wrote");
  });

  it("price migration targets match the seed catalogue", () => {
    for (const c of PRICE_CHANGES) {
      const s = SERVICES.find((x) => x.slug === c.slug);
      expect(s, c.slug).toBeDefined();
      expect(s?.priceCents ?? null, c.slug).toBe(c.to.priceCents);
      expect(s?.priceText ?? null, c.slug).toBe(c.to.priceText);
    }
  });

  it("uses the client's proposed Dublin prices", () => {
    const price = (slug: string) => PACKAGES.find((p) => p.slug === slug)?.price;
    expect(price("basic-health-check")).toBe("€199");
    expect(price("classic-health-check")).toBe("€299");
    expect(price("gold-health-check")).toBe("€449");
    expect(price("echocardiogram")).toBe("€250");
    expect(price("24-hour-blood-pressure-monitor")).toBe("€100");
    expect(price("sti-screening")).toBe("€180");
    expect(price("female-health-screening")).toBe("€299");
    expect(price("male-health-screening")).toBe("€299");
    const cents = (slug: string) => SERVICES.find((s) => s.slug === slug)?.priceCents;
    expect(cents("gp-consultation")).toBe(6500);
    expect(cents("weekend-gp-consultation")).toBe(7500);
    expect(cents("consultant-cardiology")).toBe(23000);
  });
});
