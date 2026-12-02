import { describe, expect, it } from "vitest";
import {
  csvCell,
  EIRCODE_ROUTING_KEYS,
  eircodeProblem,
  formatEuro,
  normaliseEircode,
  normalisePhone,
  parseEuroToCents,
  priceLabel,
  slugify,
} from "@/lib/format";
import { DEFAULT_TEMPLATES, fillTemplate, PLACEHOLDERS, unknownPlaceholders } from "@/lib/emailTemplates";
import { PatientInputSchema } from "@/lib/schemas/patient";
import { addDays, ageOn, localToUtc, weekdayOf } from "@/lib/time";

describe("format helpers", () => {
  it("money", () => {
    expect(formatEuro(6000)).toBe("€60");
    expect(formatEuro(6050)).toBe("€60.50");
    expect(parseEuroToCents("€60.5")).toBe(6050);
    expect(parseEuroToCents("abc")).toBeNull();
    expect(priceLabel({ priceCents: 3000, priceText: "From €30" })).toBe("From €30");
  });
  it("Eircode", () => {
    expect(normaliseEircode("x91w68e")).toBe("X91 W68E");
    expect(normaliseEircode("D6W 1234")).toBe("D6W 1234");
    expect(normaliseEircode("B12 3456")).toBeNull();
    // Right shape, but not a real routing key.
    expect(normaliseEircode("A11 W68E")).toBeNull();
    expect(normaliseEircode("X99 W68E")).toBeNull();
    expect(normaliseEircode("x42 ac12")).toBe("X42 AC12");
    expect(EIRCODE_ROUTING_KEYS.size).toBe(139);
    expect(eircodeProblem("X91 W68E")).toBeNull();
    expect(eircodeProblem("")).toMatch(/Enter your Eircode/);
    expect(eircodeProblem("X91")).toMatch(/7 characters/);
    expect(eircodeProblem("A11 W68E")).toMatch(/A11 is not an Irish Eircode area/);
  });
  it("phone to E.164", () => {
    expect(normalisePhone("086 123 4567")).toBe("+353861234567");
    expect(normalisePhone("+353 (0)86 123 4567")).toBe("+353861234567");
    expect(normalisePhone("051 876531")).toBe("+35351876531");
    expect(normalisePhone("12")).toBeNull();
  });
  it("CSV formula-injection guard", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell('a "b"')).toBe(`"a ""b"""`);
  });
  it("slugs", () => expect(slugify("Women's Health & Screening")).toBe("womens-health-screening"));
});

describe("dates", () => {
  it("calendar maths and ages", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekdayOf("2026-12-04")).toBe(5);
    expect(ageOn("2009-12-05", "2026-12-04")).toBe(16);
    expect(localToUtc("2027-03-28", 60)).toBeNull();
  });
});

describe("email templates", () => {
  it("contain no placeholder for health data and only whitelisted placeholders", () => {
    for (const t of Object.values(DEFAULT_TEMPLATES))
      expect(unknownPlaceholders(`${t.subject} ${t.body}`)).toEqual([]);
    expect(PLACEHOLDERS.some((p) => /answer|question|health|dob|birth|symptom/i.test(p))).toBe(false);
    expect(unknownPlaceholders("Hi {name} {answers}")).toEqual(["answers"]);
    expect(fillTemplate("Hi {name}", { name: "Aoife" })).toBe("Hi Aoife");
  });
});

describe("patient registration schema", () => {
  const base = {
    firstName: "Aoife",
    lastName: "Murphy",
    dateOfBirth: "1990-05-01",
    sexAtBirth: "FEMALE",
    mobile: "086 123 4567",
    email: "Aoife@Example.ie",
    addressLine1: "1 Main St",
    town: "Waterford",
    eircode: "x91w68e",
  };
  it("normalises valid input", () => {
    const p = PatientInputSchema.parse(base);
    expect(p.email).toBe("aoife@example.ie");
    expect(p.mobile).toBe("+353861234567");
    expect(p.eircode).toBe("X91 W68E");
  });
  it("requires a guardian for under-18s", () => {
    const r = PatientInputSchema.safeParse({
      ...base,
      dateOfBirth: `${new Date().getFullYear() - 10}-01-01`,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(
      expect.arrayContaining(["guardianName", "guardianRelationship", "guardianPhone"]),
    );
  });
});

import { fieldErrors } from "@/lib/schemas/patient";

describe("friendly validation messages (D-31)", () => {
  it("never shows zod's technical wording", () => {
    const r = PatientInputSchema.safeParse({});
    expect(r.success).toBe(false);
    const msgs = Object.values(fieldErrors(r.error!));
    expect(msgs.length).toBeGreaterThan(5);
    for (const m of msgs) expect(m).not.toMatch(/expected|received|Invalid input|undefined/i);
  });
});

import { dobLabel } from "@/lib/time";

describe("date of birth display (persona 3)", () => {
  it("shows an unambiguous date with the age", () => {
    expect(dobLabel("1959-07-15", "2026-12-01")).toBe("15 July 1959 (age 67)");
    expect(dobLabel("1959-12-07", "2026-12-01")).toBe("7 December 1959 (age 66)");
  });
});

describe("rate-limit wait message (persona 8)", () => {
  it("says how many minutes to wait", async () => {
    const { rateLimitedCopy } = await import("@/lib/errors");
    expect(rateLimitedCopy(30)).toBe("Too many attempts. Please try again in 1 minute.");
    expect(rateLimitedCopy(421)).toBe("Too many attempts. Please try again in 8 minutes.");
  });
});

describe("payment line (persona 6)", async () => {
  const { paymentLine } = await import("@/lib/format");
  it("names the declared card and explains 'from' prices", () => {
    expect(
      paymentLine({
        paymentStatus: "UNPAID",
        priceCents: 7000,
        medicalCardDeclared: true,
        coverType: "GP_VISIT_CARD",
      }),
    ).toBe("GP visit card: the clinic will confirm the fee");
    expect(
      paymentLine({
        paymentStatus: "UNPAID",
        priceCents: 7000,
        medicalCardDeclared: true,
        coverType: "MEDICAL_CARD",
      }),
    ).toBe("Medical card: the clinic will confirm the fee");
    expect(paymentLine({ paymentStatus: "UNPAID", priceCents: 3000, priceText: "From €30" })).toBe(
      "From €30 to pay at the clinic; the final fee is confirmed at the clinic",
    );
    expect(paymentLine({ paymentStatus: "PAID", priceCents: 10000, priceText: "From €100" })).toMatch(
      /€100 paid online \(from €100; the final fee/,
    );
    expect(paymentLine({ paymentStatus: "UNPAID", priceCents: 6000, priceText: null })).toBe(
      "€60 to pay at the clinic",
    );
  });
});
