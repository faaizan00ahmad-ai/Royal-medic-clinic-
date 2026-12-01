import { describe, expect, it } from "vitest";
import { easterSunday, irishPublicHolidays } from "@/lib/irishHolidays";

describe("Irish public holidays", () => {
  it("computes Easter", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
  });
  it("lists the ten 2027 holidays", () => {
    const d = Object.fromEntries(irishPublicHolidays(2027).map((h) => [h.name, h.date]));
    expect(Object.keys(d)).toHaveLength(10);
    expect(d["St Brigid's Day"]).toBe("2027-02-01");
    expect(d["Easter Monday"]).toBe("2027-03-29");
    expect(d["May bank holiday"]).toBe("2027-05-03");
    expect(d["June bank holiday"]).toBe("2027-06-07");
    expect(d["August bank holiday"]).toBe("2027-08-02");
    expect(d["October bank holiday"]).toBe("2027-10-25");
    expect(d["Christmas Day"]).toBe("2027-12-25");
    expect(d["St Stephen's Day"]).toBe("2027-12-26");
  });
  it("uses 1 February when it is a Friday (St Brigid's Day 2030)", () => {
    expect(irishPublicHolidays(2030).find((h) => h.name === "St Brigid's Day")?.date).toBe("2030-02-01");
    expect(irishPublicHolidays(2026).find((h) => h.name === "St Brigid's Day")?.date).toBe("2026-02-02");
  });
});
