import { describe, expect, it } from "vitest";
import {
  computeAvailability,
  firstSlot,
  isSlotFree,
  mergeRanges,
  subtractRange,
  type EngineInput,
} from "@/server/domain/availability/engine";

const TZ = "Europe/Dublin";
// Fri 4 Dec 2026 and Sat 5 Dec 2026 (winter, UTC+0)
const FRI = "2026-12-04";
const SAT = "2026-12-05";

function base(over: Partial<EngineInput> = {}): EngineInput {
  return {
    tz: TZ,
    now: new Date("2026-12-01T09:00:00Z"),
    fromDate: FRI,
    days: 1,
    durationMin: 15,
    bufferAfterMin: 0,
    slotIntervalMin: 15,
    minNoticeMin: 60,
    maxDaysAhead: 60,
    doctorIds: ["d1"],
    weekly: [
      { doctorId: "d1", weekday: 5, startMin: 18 * 60, endMin: 22 * 60 },
      { doctorId: "d1", weekday: 6, startMin: 18 * 60, endMin: 22 * 60 },
    ],
    extras: [],
    timeOff: [],
    busy: [],
    ...over,
  };
}
const times = (r: ReturnType<typeof computeAvailability>, d = FRI) => (r.slots[d] ?? []).map((s) => s.t);

describe("range helpers", () => {
  it("merges overlapping and adjacent ranges", () => {
    expect(
      mergeRanges([
        [60, 120],
        [100, 200],
        [200, 210],
        [300, 400],
      ]),
    ).toEqual([
      [60, 210],
      [300, 400],
    ]);
  });
  it("subtracts a middle cut", () => {
    expect(subtractRange([[0, 100]], [40, 60])).toEqual([
      [0, 40],
      [60, 100],
    ]);
  });
});

describe("computeAvailability", () => {
  it("slices a Friday evening 18:00-22:00 into 16 slots ending 21:45 (22:00 boundary)", () => {
    const r = computeAvailability(base());
    expect(times(r)).toHaveLength(16);
    expect(times(r)[0]).toBe("18:00");
    expect(times(r).at(-1)).toBe("21:45");
    expect(r.slots[FRI]![0]!.start).toBe("2026-12-04T18:00:00.000Z");
  });

  it("respects service duration (30 min -> last start 21:30)", () => {
    const r = computeAvailability(base({ durationMin: 30 }));
    expect(times(r).at(-1)).toBe("21:30");
  });

  it("closed days return no slots", () => {
    const r = computeAvailability(base({ fromDate: "2026-12-03" }));
    expect(times(r, "2026-12-03")).toEqual([]);
    expect(r.days[0]).toEqual({ date: "2026-12-03", count: 0, open: false });
  });

  it("aligns starts to the grid from local midnight", () => {
    const r = computeAvailability(
      base({ weekly: [{ doctorId: "d1", weekday: 5, startMin: 18 * 60 + 5, endMin: 19 * 60 }] }),
    );
    expect(times(r)).toEqual(["18:15", "18:30", "18:45"]);
  });

  it("supports several ranges on one day", () => {
    const r = computeAvailability(
      base({
        weekly: [
          { doctorId: "d1", weekday: 5, startMin: 9 * 60, endMin: 9 * 60 + 30 },
          { doctorId: "d1", weekday: 5, startMin: 18 * 60, endMin: 18 * 60 + 30 },
        ],
      }),
    );
    expect(times(r)).toEqual(["09:00", "09:15", "18:00", "18:15"]);
  });

  it("adds one-off extra sessions on other days", () => {
    const r = computeAvailability(
      base({
        fromDate: "2026-12-02",
        extras: [{ doctorId: "d1", date: "2026-12-02", startMin: 600, endMin: 630 }],
      }),
    );
    expect(times(r, "2026-12-02")).toEqual(["10:00", "10:15"]);
  });

  it("applies minimum notice relative to now", () => {
    const now = new Date("2026-12-04T19:10:00Z"); // 19:10 local
    const r = computeAvailability(base({ now }));
    expect(times(r)[0]).toBe("20:15");
  });

  it("minimum notice at 22:00 closing leaves nothing that evening", () => {
    const r = computeAvailability(base({ now: new Date("2026-12-04T21:00:00Z") }));
    expect(times(r)).toEqual([]);
  });

  it("walk-ins may ignore minimum notice", () => {
    const r = computeAvailability(base({ now: new Date("2026-12-04T21:00:00Z"), ignoreMinNotice: true }));
    expect(times(r)).toEqual(["21:00", "21:15", "21:30", "21:45"]);
  });

  it("enforces the booking horizon (maxDaysAhead)", () => {
    const r = computeAvailability(base({ maxDaysAhead: 2 }));
    expect(times(r)).toEqual([]);
  });

  it("never offers past dates", () => {
    const r = computeAvailability(base({ now: new Date("2026-12-10T09:00:00Z") }));
    expect(times(r)).toEqual([]);
  });

  it("removes slots overlapping busy intervals (incl. different durations)", () => {
    const busy = [
      { doctorId: "d1", start: new Date("2026-12-04T18:30:00Z"), end: new Date("2026-12-04T19:00:00Z") },
    ];
    const r = computeAvailability(base({ busy, durationMin: 30 }));
    // 18:00 (18:00-18:30) ok; 18:15 overlaps; 18:30 & 18:45 overlap; 19:00 ok
    expect(times(r).slice(0, 2)).toEqual(["18:00", "19:00"]);
  });

  it("buffer after the appointment blocks the next slot but may run past closing", () => {
    const busy = [
      { doctorId: "d1", start: new Date("2026-12-04T18:00:00Z"), end: new Date("2026-12-04T18:15:00Z") },
    ];
    const r = computeAvailability(base({ busy, bufferAfterMin: 15 }));
    expect(times(r)).not.toContain("18:00");
    expect(times(r)).toContain("21:45"); // 21:45-22:00 + buffer to 22:15 is allowed
    // slot 17:45 doesn't exist; 18:15 start + 15 + 15 buffer is fine (busy ended 18:15)
    expect(times(r)[0]).toBe("18:15");
  });

  it("a slot immediately before a busy one with buffer is blocked", () => {
    const busy = [
      { doctorId: "d1", start: new Date("2026-12-04T18:30:00Z"), end: new Date("2026-12-04T18:45:00Z") },
    ];
    const r = computeAvailability(base({ busy, bufferAfterMin: 15 }));
    // 18:15 + 15 min + 15 buffer = 18:45 > 18:30 -> blocked
    expect(times(r)).not.toContain("18:15");
    expect(times(r)).toContain("18:00");
  });

  it("whole-day clinic closure removes the day", () => {
    const timeOff = [{ doctorId: null, startDate: FRI, endDate: FRI, startMin: null, endMin: null }];
    const r = computeAvailability(base({ timeOff }));
    expect(times(r)).toEqual([]);
  });

  it("partial doctor time off subtracts a range", () => {
    const timeOff = [{ doctorId: "d1", startDate: FRI, endDate: SAT, startMin: 19 * 60, endMin: 21 * 60 }];
    const r = computeAvailability(base({ timeOff, days: 2 }));
    expect(times(r)).toEqual(["18:00", "18:15", "18:30", "18:45", "21:00", "21:15", "21:30", "21:45"]);
    expect(times(r, SAT)).toHaveLength(8);
  });

  it("time off for another doctor does not affect this doctor", () => {
    const timeOff = [{ doctorId: "d2", startDate: FRI, endDate: FRI, startMin: null, endMin: null }];
    expect(times(computeAvailability(base({ timeOff })))).toHaveLength(16);
  });

  it("'any doctor' merges slots and lists every free doctor", () => {
    const r = computeAvailability(
      base({
        doctorIds: ["d1", "d2"],
        weekly: [
          { doctorId: "d1", weekday: 5, startMin: 18 * 60, endMin: 18 * 60 + 30 },
          { doctorId: "d2", weekday: 5, startMin: 18 * 60 + 15, endMin: 18 * 60 + 45 },
        ],
        busy: [
          { doctorId: "d1", start: new Date("2026-12-04T18:15:00Z"), end: new Date("2026-12-04T18:30:00Z") },
        ],
      }),
    );
    expect(r.slots[FRI]).toEqual([
      { t: "18:00", start: "2026-12-04T18:00:00.000Z", doctors: ["d1"] },
      { t: "18:15", start: "2026-12-04T18:15:00.000Z", doctors: ["d2"] },
      { t: "18:30", start: "2026-12-04T18:30:00.000Z", doctors: ["d2"] },
    ]);
  });

  it("summer time: 18:00 Irish time is 17:00 UTC", () => {
    const r = computeAvailability(
      base({ now: new Date("2027-06-01T09:00:00Z"), fromDate: "2027-06-04", maxDaysAhead: 30 }),
    );
    expect(r.slots["2027-06-04"]![0]!.start).toBe("2027-06-04T17:00:00.000Z");
  });

  it("DST spring-forward (Sun 28 Mar 2027): no slots inside 01:00-02:00", () => {
    const r = computeAvailability(
      base({
        now: new Date("2027-03-20T09:00:00Z"),
        fromDate: "2027-03-28",
        weekly: [{ doctorId: "d1", weekday: 0, startMin: 0, endMin: 3 * 60 }],
      }),
    );
    const t = times(r, "2027-03-28");
    expect(t).toContain("00:45");
    expect(t).not.toContain("01:00");
    expect(t).not.toContain("01:45");
    expect(t).toContain("02:00");
    const starts = r.slots["2027-03-28"]!.map((s) => s.start);
    expect(new Set(starts).size).toBe(starts.length);
    expect(r.slots["2027-03-28"]!.find((s) => s.t === "02:00")!.start).toBe("2027-03-28T01:00:00.000Z");
  });

  it("DST fall-back (Sun 31 Oct 2027): each local time once, no duplicates", () => {
    const r = computeAvailability(
      base({
        now: new Date("2027-10-20T09:00:00Z"),
        fromDate: "2027-10-31",
        weekly: [{ doctorId: "d1", weekday: 0, startMin: 0, endMin: 3 * 60 }],
      }),
    );
    const t = times(r, "2027-10-31");
    expect(t).toHaveLength(12);
    expect(new Set(t).size).toBe(12);
    // 01:00 local first occurrence is still summer time (00:00 UTC)
    expect(r.slots["2027-10-31"]!.find((s) => s.t === "01:00")!.start).toBe("2027-10-31T00:00:00.000Z");
    expect(r.slots["2027-10-31"]!.find((s) => s.t === "02:00")!.start).toBe("2027-10-31T02:00:00.000Z");
  });

  it("marks a fully booked day as open (full), not closed (D-25)", () => {
    const busy = [
      { doctorId: "d1", start: new Date("2026-12-04T18:00:00Z"), end: new Date("2026-12-04T22:00:00Z") },
    ];
    expect(computeAvailability(base({ busy })).days[0]).toEqual({ date: FRI, count: 0, open: true });
  });

  it("returns per-day counts for the day strip", () => {
    const r = computeAvailability(base({ days: 3 }));
    expect(r.days).toEqual([
      { date: FRI, count: 16, open: true },
      { date: SAT, count: 16, open: true },
      { date: "2026-12-06", count: 0, open: false },
    ]);
  });

  it("isSlotFree and firstSlot", () => {
    const input = base();
    expect(isSlotFree(input, "d1", new Date("2026-12-04T18:15:00Z"), FRI)).toBe(true);
    expect(isSlotFree(input, "d1", new Date("2026-12-04T18:10:00Z"), FRI)).toBe(false);
    const r = computeAvailability(base({ fromDate: "2026-12-02", days: 5 }));
    expect(firstSlot(r)?.date).toBe(FRI);
  });
});
