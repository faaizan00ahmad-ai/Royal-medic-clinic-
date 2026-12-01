import { describe, expect, it } from "vitest";
import { findOverlaps } from "@/lib/overlaps";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 5, h, m));
const row = (id: string, doctorId: string, s: Date, e: Date, status = "CONFIRMED") => ({
  id,
  reference: `RM-${id}`,
  doctorId,
  status,
  startsAt: s,
  blockedUntil: e,
});

describe("diary overlap flag", () => {
  it("flags overlapping active bookings of the same doctor only", () => {
    const o = findOverlaps([
      row("A", "d1", at(19), at(19, 30)),
      row("B", "d1", at(19, 15), at(19, 45)),
      row("C", "d2", at(19, 15), at(19, 45)),
      row("D", "d1", at(19, 45), at(20)),
      row("E", "d1", at(19, 15), at(19, 45), "CANCELLED"),
    ]);
    expect(o.get("A")).toEqual(["RM-B"]);
    expect(o.get("B")).toEqual(["RM-A"]);
    expect(o.has("C")).toBe(false);
    expect(o.has("D")).toBe(false);
    expect(o.has("E")).toBe(false);
  });
});
