import { expect, test, type APIRequestContext } from "@playwright/test";
import type { Answers, QuestionDef, SectionDef } from "../../src/lib/schemas/questionnaire";
import { evalShowIf, redFlagMatches } from "../../src/lib/questionnaire/evaluate";

/** The Android app's JSON API (/api/app/*): the same booking rules as the website wizard. */

type Ok<T> = { ok: true; data: T };
type Fail = { ok: false; error: string; fields?: Record<string, string> };
type Slots = { days: { date: string }[]; slots: Record<string, { start: string }[]> };
interface Catalogue {
  services: { slug: string; priceCents: number }[];
  packages: unknown[];
  clinic: { phones: string[] };
}

/** The first two free times for a service (within 12 weeks). */
async function freeTimes(request: APIRequestContext, service: string): Promise<[string, string]> {
  let from = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 4; i++) {
    const res = await request.get(`/api/availability?service=${service}&from=${from}&days=21`);
    expect(res.ok()).toBeTruthy();
    const starts = Object.values(((await res.json()) as Slots).slots)
      .flat()
      .map((s) => s.start);
    if (starts.length >= 2) return [starts[0]!, starts[1]!];
    from = new Date(Date.parse(from) + 21 * 86_400_000).toISOString().slice(0, 10);
  }
  throw new Error("no free times in the next 12 weeks");
}

/** A calm answer for every visible required question (never one that raises a red flag). */
function answer(sections: SectionDef[], ctx: Record<string, string | number>): Answers {
  const a: Answers = {};
  const calm = (q: QuestionDef) => {
    const opts = q.options ?? [];
    const pick =
      opts.find((o) => /^(no|none)/i.test(o.label) && !redFlagMatches(q.redFlag, o.value)) ??
      opts.find((o) => !redFlagMatches(q.redFlag, o.value));
    switch (q.type) {
      case "YESNO":
        return redFlagMatches(q.redFlag, "no") ? "yes" : "no";
      case "SINGLE":
        return pick?.value ?? "";
      case "MULTI":
        return pick ? [pick.value] : [];
      case "SCALE":
        return q.minValue ?? 0;
      case "DATE":
        return "2026-01-15";
      case "FILE":
        return [];
      default:
        return "Routine check, feeling well.";
    }
  };
  for (const s of sections)
    for (const q of s.questions)
      if (q.required && q.type !== "FILE" && evalShowIf(q.showIf, a, ctx)) a[q.key] = calm(q);
  return a;
}

test("app API: catalogue, hold, health questions, booking confirmed", async ({ request }) => {
  const cat = (await (await request.get("/api/app/catalogue")).json()) as Catalogue;
  expect(cat.services.length).toBeGreaterThan(0);
  expect(cat.services.every((s) => s.priceCents > 0)).toBeTruthy();
  expect(cat.packages.length).toBeGreaterThan(0);
  expect(cat.clinic.phones.length).toBeGreaterThan(0);

  // One new hold only: fresh holds are capped per IP (4 in 20 minutes) and the suite shares one IP.
  const svc = "gp-consultation";
  const [first, second] = await freeTimes(request, svc);
  const isFree = async (start: string) => {
    const res = await request.get(`/api/availability?service=${svc}&from=${start.slice(0, 10)}&days=1`);
    return Object.values(((await res.json()) as Slots).slots)
      .flat()
      .some((s) => s.start === start);
  };
  const hold1 = (await (
    await request.post("/api/app/hold", { data: { serviceSlug: svc, doctorId: "any", start: first } })
  ).json()) as Ok<{ token: string; startsAt: string }>;
  expect(hold1.ok).toBe(true);
  expect(hold1.data.startsAt).toBe(first);
  expect(await isFree(first)).toBe(false);

  // Changing the time (the patient picks another one) gives the first time back.
  const hold = (await (
    await request.post("/api/app/hold", {
      data: { serviceSlug: svc, doctorId: "any", start: second, previousToken: hold1.data.token },
    })
  ).json()) as Ok<{ token: string; startsAt: string }>;
  expect(hold.ok).toBe(true);
  expect(await isFree(first)).toBe(true);
  expect(await isFree(second)).toBe(false);
  const token = hold.data.token;

  expect((await request.patch("/api/app/hold", { data: { token } })).ok()).toBeTruthy();

  const qs = (await (await request.post("/api/app/questions", { data: { token } })).json()) as Ok<{
    questionnaires: { versionId: string; sections: SectionDef[] }[];
  }>;

  const patient = {
    firstName: "Aoife",
    lastName: "Appbooking",
    dateOfBirth: "1985-03-02",
    sexAtBirth: "FEMALE",
    mobile: "086 123 4567",
    email: `app-${Date.now()}@example.test`,
    addressLine1: "1 Main Street",
    town: "Dublin",
    eircode: "D02 X285",
  };
  const consents = { emergency: true, privacy: true, terms: true, comms: true, health: true };

  // Missing details come back per field, for the app to show next to each box.
  const bad = await request.post("/api/app/book", {
    data: {
      holdToken: token,
      patient: { ...patient, email: "not-an-email" },
      consents,
      paymentChoice: "CLINIC",
    },
  });
  expect(bad.status()).toBe(422);
  expect(((await bad.json()) as Fail).fields?.["patient.email"]).toBeTruthy();

  const ctx = { sexAtBirth: "FEMALE", ageYears: 41, ageBand: "adult" };
  const answers = Object.fromEntries(
    qs.data.questionnaires.map((q) => [q.versionId, answer(q.sections, ctx)]),
  );
  const res = await request.post("/api/app/book", {
    data: { holdToken: token, patient, consents, answers, paymentChoice: "CLINIC" },
  });
  const body = (await res.json()) as Ok<{ kind: string; manageUrl: string }> | Fail;
  expect(body, JSON.stringify(body)).toMatchObject({ ok: true, data: { kind: "confirmed" } });
  expect(body.ok && body.data.manageUrl).toContain("/appointment/");

  // The hold is used up: the same token cannot book twice.
  const again = await request.post("/api/app/book", {
    data: { holdToken: token, patient, consents, answers, paymentChoice: "CLINIC" },
  });
  expect(again.ok()).toBeFalsy();
});

test("app details check uses the booking rules and stores nothing", async ({ request }) => {
  const good = {
    firstName: "Aoife",
    lastName: "Test",
    dateOfBirth: "1990-05-01",
    sexAtBirth: "FEMALE",
    mobile: "086 123 4567",
    email: "Aoife@Example.ie",
    addressLine1: "1 Main Street",
    town: "Dublin",
    eircode: "d02x285",
  };
  const ok = await request.post("/api/app/check-details", { data: { patient: good } });
  expect(ok.status()).toBe(200);
  const okBody = (await ok.json()) as { data: { patient: { email: string; eircode: string } } };
  expect(okBody.data.patient.email).toBe("aoife@example.ie");
  expect(okBody.data.patient.eircode).toBe("D02 X285");
  const badPhone = await request.post("/api/app/check-details", {
    data: { patient: { ...good, mobile: "12" } },
  });
  expect(badPhone.status()).toBe(422);
  expect(((await badPhone.json()) as { fields: Record<string, string> }).fields).toHaveProperty("mobile");
  // Under 18: a parent or guardian is needed (checked once the other details are valid).
  const minor = await request.post("/api/app/check-details", {
    data: { patient: { ...good, dateOfBirth: "2015-01-01" } },
  });
  expect(minor.status()).toBe(422);
  const minorFields = ((await minor.json()) as { fields: Record<string, string> }).fields;
  expect(Object.keys(minorFields)).toEqual(expect.arrayContaining(["guardianName", "guardianPhone"]));
});
