import { describe, expect, it } from "vitest";
import { childBooking, forChild } from "@/server/domain/notifications";
import { DEFAULT_TEMPLATES, fillTemplate } from "@/lib/emailTemplates";

describe("child bookings (persona 2)", () => {
  const patient = {
    firstName: "Zofia",
    preferredName: null,
    dateOfBirth: new Date("2019-03-02T00:00:00Z"),
    guardianName: "Tomasz Nowak",
  };
  it("greets the guardian, names the child and says a parent must attend", () => {
    const who = childBooking({ startsAt: new Date("2026-12-04T18:00:00Z"), patient });
    expect(who).toEqual({ child: "Zofia", guardian: "Tomasz" });
    const t = forChild(DEFAULT_TEMPLATES.BOOKING_CONFIRMATION, who!.child);
    const text = fillTemplate(t.body, { name: who!.guardian, service: "GP consultation" });
    expect(text).toMatch(/^Hello Tomasz,/);
    expect(text).toContain("Zofia’s GP consultation");
    expect(text).toContain("A parent or guardian must come to the appointment with Zofia.");
    expect(forChild(DEFAULT_TEMPLATES.CANCELLED, "Zofia").subject).toBe("Zofia’s appointment was cancelled");
  });
  it("adults are unchanged", () => {
    expect(
      childBooking({
        startsAt: new Date(),
        patient: { ...patient, dateOfBirth: new Date("1980-01-01T00:00:00Z") },
      }),
    ).toBeNull();
    expect(forChild(DEFAULT_TEMPLATES.CANCELLED, undefined)).toBe(DEFAULT_TEMPLATES.CANCELLED);
  });
});
