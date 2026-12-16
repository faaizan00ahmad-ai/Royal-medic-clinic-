import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/infra/db";
import { createHold } from "@/server/domain/booking/holds";
import { submitBooking } from "@/server/domain/booking/submit";
import { confirmPaid } from "@/server/domain/payments";
import { cancelByPatient } from "@/server/domain/booking/manage";
import {
  issueDeviceToken,
  knownPatientSummary,
  prefillFromDevice,
  resolveKnownPatient,
  revokeDeviceToken,
  signBookAgain,
  verifyBookAgain,
} from "@/server/domain/patients";
import { runDueJobs } from "@/server/domain/jobs";
import { signManageToken } from "@/server/infra/tokens";
import { sha256Hex } from "@/server/infra/crypto";
import { localToUtc, addDays, todayLocal, weekdayOf } from "@/lib/time";
import { irishPublicHolidays } from "@/lib/irishHolidays";
import type { BookingSubmit } from "@/lib/schemas/booking";
import { PatientInputSchema } from "@/lib/schemas/patient";

let serviceId = "";
let longServiceId = "";
let doctorId = "";
let friday = "";

const rawPatient = {
  firstName: "Aoife",
  lastName: "Test",
  dateOfBirth: "1990-01-01",
  sexAtBirth: "FEMALE" as const,
  mobile: "+353861234567",
  email: "aoife@example.test",
  addressLine1: "1 Main St",
  town: "Waterford",
  eircode: "X91 W68E",
  coverType: "NONE" as const,
  interpreterRequired: false,
};
const patient = PatientInputSchema.parse(rawPatient);
const consents = {
  emergency: true as const,
  privacy: true as const,
  terms: true as const,
  comms: true as const,
  health: true as const,
  marketing: false,
};

beforeAll(async () => {
  // Booking uses the first active location, so share it with the other test files (they run
  // against the same database in any order) instead of adding a second one.
  const loc =
    (await db.location.findFirst({ where: { active: true }, orderBy: { sort: "asc" } })) ??
    (await db.location.create({
      data: {
        slug: "t",
        name: "Test clinic",
        addressLine1: "x",
        town: "Waterford",
        eircode: "X91 W68E",
        email: "t@example.test",
        phones: ["051 000000"],
      },
    }));
  const d = await db.doctor.create({ data: { slug: "dr-t", name: "Dr Test" } });
  doctorId = d.id;
  const s = await db.service.create({
    data: {
      slug: "gp",
      name: "GP",
      durationMin: 15,
      priceCents: 6000,
      bookableOnline: true,
      requiresGeneralQuestionnaire: false,
    },
  });
  const s2 = await db.service.create({
    data: {
      slug: "long",
      name: "Long",
      durationMin: 30,
      priceCents: 9000,
      bookableOnline: true,
      requiresGeneralQuestionnaire: false,
    },
  });
  serviceId = s.id;
  longServiceId = s2.id;
  await db.doctorService.createMany({
    data: [
      { doctorId, serviceId },
      { doctorId, serviceId: longServiceId },
    ],
  });
  await db.weeklyHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      locationId: loc.id,
      doctorId,
      weekday,
      startMin: 8 * 60,
      endMin: 22 * 60,
    })),
  });
  let day = addDays(todayLocal(new Date()), 3);
  // Skip bank holidays (e.g. Christmas Day): other test files add them as clinic closures.
  const holiday = (d: string) => irishPublicHolidays(Number(d.slice(0, 4))).some((h) => h.date === d);
  while (weekdayOf(day) !== 5 || holiday(day)) day = addDays(day, 1);
  friday = day;
});

const at = (min: number) => localToUtc(friday, min)!;

describe("holds and double booking", () => {
  it("N parallel holds for the same slot: exactly one wins", async () => {
    const start = at(18 * 60);
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => createHold({ serviceId, doctorId, start })),
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    const taken = results.filter(
      (r) => r.status === "rejected" && (r.reason as { code?: string }).code === "SLOT_TAKEN",
    );
    expect(ok).toHaveLength(1);
    expect(taken).toHaveLength(7);
  });

  it("V-9: a burst of 30 requests on one slot: one winner, every loser gets SLOT_TAKEN quickly", async () => {
    const start = at(18 * 60 + 45);
    const t0 = Date.now();
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () => createHold({ serviceId, doctorId, start })),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const codes = results.flatMap((r) =>
      r.status === "rejected" ? [(r.reason as { code?: string }).code] : [],
    );
    expect(
      codes.filter((c) => c !== "SLOT_TAKEN"),
      JSON.stringify(
        results
          .filter((r) => r.status === "rejected" && (r.reason as { code?: string }).code !== "SLOT_TAKEN")
          .map((r) => String((r as PromiseRejectedResult).reason).slice(0, 400))
          .slice(0, 3),
      ),
    ).toEqual([]);
    expect(Date.now() - t0).toBeLessThan(30_000);
  });

  it("overlapping 30- and 15-minute bookings: only one succeeds", async () => {
    const results = await Promise.allSettled([
      createHold({ serviceId: longServiceId, doctorId, start: at(19 * 60) }),
      createHold({ serviceId, doctorId, start: at(19 * 60 + 15) }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("an expired hold frees the slot for the next person", async () => {
    const start = at(20 * 60);
    const h = await createHold({ serviceId, doctorId, start });
    await db.appointment.update({
      where: { id: h.appointmentId },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });
    const h2 = await createHold({ serviceId, doctorId, start });
    expect(h2.appointmentId).not.toBe(h.appointmentId);
    expect((await db.appointment.findUnique({ where: { id: h.appointmentId } }))?.status).toBe("EXPIRED");
  });

  it("rejects times outside the doctor's hours", async () => {
    await expect(createHold({ serviceId, doctorId, start: at(23 * 60) })).rejects.toMatchObject({
      code: "SLOT_INVALID",
    });
  });
});

describe("booking submit, payment and cancellation", () => {
  const input = (choice: "CLINIC" | "ONLINE"): BookingSubmit => ({
    relationship: "SELF",
    useKnown: false,
    patient,
    answers: {},
    uploadIds: [],
    consents,
    paymentChoice: choice,
    remember: false,
  });

  it("pay at clinic: confirmed, consents recorded, emails queued", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(9 * 60) });
    const r = await submitBooking(input("CLINIC"), { holdToken: h.token, actor: { type: "PATIENT" } });
    expect(r.kind).toBe("confirmed");
    const a = await db.appointment.findUniqueOrThrow({
      where: { id: h.appointmentId },
      include: { consents: true },
    });
    expect(a.status).toBe("CONFIRMED");
    expect(a.paymentStatus).toBe("UNPAID");
    expect(a.consents.map((c) => c.type).sort()).toEqual([
      "APPOINTMENT_COMMS",
      "BOOKING_TERMS",
      "BOOKING_TERMS",
      "HEALTH_DATA_PROCESSING",
      "MARKETING",
      "PRIVACY_NOTICE",
    ]);
    expect(a.consents.some((c) => c.policyVersion.startsWith("emergency-notice-acknowledged"))).toBe(true); // D-01
    expect(await db.job.count({ where: { idempotencyKey: { startsWith: `confirm:${a.id}` } } })).toBe(1);
    await runDueJobs(20);
    const log = await db.messageLog.findFirst({
      where: { appointmentId: a.id, kind: "BOOKING_CONFIRMATION" },
    });
    expect(log?.status).toBe("SENT");
    expect(log?.bodyPreview).not.toMatch(/1990-01-01/);
  });

  it("an expired hold cannot be submitted", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(9 * 60 + 30) });
    await db.appointment.update({
      where: { id: h.appointmentId },
      data: { holdExpiresAt: new Date(Date.now() - 1) },
    });
    await expect(
      submitBooking(input("CLINIC"), { holdToken: h.token, actor: { type: "PATIENT" } }),
    ).rejects.toMatchObject({ code: "HOLD_EXPIRED" });
  });

  it("medical card holders are never charged online", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(10 * 60) });
    await submitBooking(
      {
        ...input("ONLINE"),
        patient: PatientInputSchema.parse({
          ...rawPatient,
          email: "mc@example.test",
          coverType: "MEDICAL_CARD",
        }),
      },
      { holdToken: h.token, actor: { type: "PATIENT" } },
    );
    const a = await db.appointment.findUniqueOrThrow({
      where: { id: h.appointmentId },
      include: { payments: true },
    });
    expect(a.status).toBe("CONFIRMED");
    expect(a.payments).toHaveLength(0);
  });

  it("online (mock) payment confirmation is idempotent; cancel refunds in full", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(11 * 60) });
    const r = await submitBooking(
      { ...input("ONLINE"), patient: PatientInputSchema.parse({ ...rawPatient, email: "pay@example.test" }) },
      { holdToken: h.token, actor: { type: "PATIENT" } },
    );
    expect(r.kind).toBe("checkout");
    const p = await db.payment.findFirstOrThrow({ where: { appointmentId: h.appointmentId } });
    const [x, y] = await Promise.all([
      confirmPaid(p.id, { method: "mock" }),
      confirmPaid(p.id, { method: "mock" }),
    ]);
    expect([x.outcome, y.outcome].sort()).toEqual(["already", "confirmed"]);
    expect(await db.receipt.count({ where: { appointmentId: h.appointmentId } })).toBe(1);
    const a = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } });
    await cancelByPatient(signManageToken(a.id, a.manageTokenVersion), "", { type: "PATIENT" });
    await runDueJobs(50);
    const after = await db.appointment.findUniqueOrThrow({
      where: { id: a.id },
      include: { payments: true },
    });
    expect(after.status).toBe("CANCELLED");
    expect(after.activeSlotKey).toBeNull();
    expect(after.paymentStatus).toBe("REFUNDED");
    // The slot is free again.
    await expect(createHold({ serviceId, doctorId, start: at(11 * 60) })).resolves.toBeTruthy();
  });

  it("questionnaire answers are stored encrypted, not in plain text", async () => {
    // Search the raw bytes: reading ciphertext as text fails whenever it holds a zero byte.
    const rows = await db.$queryRaw<
      { c: bigint }[]
    >`SELECT count(*)::bigint AS c FROM "QuestionnaireResponse" WHERE position(convert_to('Aoife', 'UTF8') in "answersEnc") > 0`;
    expect(Number(rows[0]?.c ?? 0)).toBe(0);
  });
});

describe("returning patients without codes", () => {
  const input = (p: ReturnType<typeof PatientInputSchema.parse>, remember = false): BookingSubmit => ({
    relationship: "SELF",
    useKnown: false,
    patient: p,
    answers: {},
    uploadIds: [],
    consents,
    paymentChoice: "CLINIC",
    remember,
  });

  it("silently matches email + DOB + surname, never overwrites stored mandatory details and returns no patient data", async () => {
    const base = PatientInputSchema.parse({ ...rawPatient, email: "match@example.test", lastName: "Byrne" });
    const h1 = await createHold({ serviceId, doctorId, start: at(12 * 60) });
    const r1 = await submitBooking(input(base), { holdToken: h1.token, actor: { type: "PATIENT" } });
    const changed = PatientInputSchema.parse({
      ...rawPatient,
      email: "MATCH@example.test",
      lastName: "byrne",
      mobile: "087 765 4321",
      gpName: "Dr GP",
    });
    const h2 = await createHold({ serviceId, doctorId, start: at(12 * 60 + 30) });
    const r2 = await submitBooking(input(changed), { holdToken: h2.token, actor: { type: "PATIENT" } });
    expect(Object.keys(r1).sort()).toEqual(Object.keys(r2).sort()); // identical response shape, matched or not
    expect(JSON.stringify(r2)).not.toMatch(/Byrne|match@|[+]353/);
    const [a1, a2] = await Promise.all([
      db.appointment.findUniqueOrThrow({ where: { id: h1.appointmentId } }),
      db.appointment.findUniqueOrThrow({ where: { id: h2.appointmentId } }),
    ]);
    expect(a2.patientId).toBe(a1.patientId);
    const p = await db.patient.findUniqueOrThrow({ where: { id: a1.patientId! } });
    expect(p.mobile).toBe("+353861234567"); // stored mandatory detail kept
    expect(p.gpName).toBe("Dr GP"); // empty optional field filled
    expect(a2.staffNote).toMatch(/mobile/);
    // Different surname => a new patient record.
    const h3 = await createHold({ serviceId, doctorId, start: at(13 * 60) });
    await submitBooking(
      input(PatientInputSchema.parse({ ...rawPatient, email: "match@example.test", lastName: "Walsh" })),
      { holdToken: h3.token, actor: { type: "PATIENT" } },
    );
    expect((await db.appointment.findUniqueOrThrow({ where: { id: h3.appointmentId } })).patientId).not.toBe(
      a1.patientId,
    );
  });

  it("remember-device token: issued only on opt-in, prefills, masks in the summary, revokes and expires", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(13 * 60 + 30) });
    const r = await submitBooking(
      input(PatientInputSchema.parse({ ...rawPatient, email: "device@example.test" }), true),
      { holdToken: h.token, actor: { type: "PATIENT" } },
    );
    expect(r.deviceToken).toBeTruthy();
    const summary = await knownPatientSummary(r.deviceToken, undefined);
    expect(summary?.maskedEmail).toBe("d***@example.test");
    expect(JSON.stringify(summary)).not.toMatch(/device@|861234567/);
    expect((await prefillFromDevice(r.deviceToken))?.email).toBe("device@example.test");
    await revokeDeviceToken(r.deviceToken);
    expect(await resolveKnownPatient(r.deviceToken, undefined)).toBeNull();
    const a = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } });
    const old = await issueDeviceToken(db, a.patientId!, new Date(Date.now() - 91 * 86_400_000));
    expect(await prefillFromDevice(old)).toBeNull();
    const h2 = await createHold({ serviceId, doctorId, start: at(14 * 60) });
    expect(
      (
        await submitBooking(
          input(PatientInputSchema.parse({ ...rawPatient, email: "nodevice@example.test" })),
          { holdToken: h2.token, actor: { type: "PATIENT" } },
        )
      ).deviceToken,
    ).toBeUndefined();
  });

  it("book-again links are signed, single-patient and expire after 30 days", async () => {
    const p = await db.patient.findFirstOrThrow();
    const t = signBookAgain(p.id);
    expect(verifyBookAgain(t)).toBe(p.id);
    expect(verifyBookAgain(`${t.slice(0, -2)}xx`)).toBeNull();
    expect(verifyBookAgain(signBookAgain(p.id, new Date(Date.now() - 31 * 86_400_000)))).toBeNull();
    expect((await knownPatientSummary(undefined, t))?.source).toBe("bookAgain");
  });

  it("a recognised patient can book without re-typing details", async () => {
    const p = await db.patient.findFirstOrThrow({ where: { emailNormalized: "device@example.test" } });
    const h = await createHold({ serviceId, doctorId, start: at(14 * 60 + 30) });
    await submitBooking(
      {
        relationship: "SELF",
        useKnown: true,
        answers: {},
        uploadIds: [],
        consents,
        paymentChoice: "CLINIC",
        remember: false,
      },
      { holdToken: h.token, knownPatientId: p.id, actor: { type: "PATIENT" } },
    );
    expect((await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } })).patientId).toBe(p.id);
  });
});

describe("per-patient cap (V-10)", () => {
  const input = (p: ReturnType<typeof PatientInputSchema.parse>): BookingSubmit => ({
    relationship: "SELF",
    useKnown: false,
    patient: p,
    answers: {},
    uploadIds: [],
    consents,
    paymentChoice: "CLINIC",
    remember: false,
  });
  it("a silent match over the cap is accepted with the same response and flagged for reception; a recognised patient is told", async () => {
    const p = PatientInputSchema.parse({ ...rawPatient, email: "cap@example.test", lastName: "Quota" });
    const results = [];
    const holds = [];
    for (const m of [15 * 60, 15 * 60 + 30, 16 * 60, 16 * 60 + 30]) {
      const h = await createHold({ serviceId, doctorId, start: at(m) });
      holds.push(h);
      results.push(await submitBooking(input(p), { holdToken: h.token, actor: { type: "PATIENT" } }));
    }
    expect(Object.keys(results[3]!).sort()).toEqual(Object.keys(results[0]!).sort());
    const last = await db.appointment.findUniqueOrThrow({ where: { id: holds[3]!.appointmentId } });
    expect(last.status).toBe("CONFIRMED");
    expect(last.staffNote).toMatch(/Over the online limit/);
    const h5 = await createHold({ serviceId, doctorId, start: at(17 * 60) });
    await expect(
      submitBooking(
        {
          relationship: "SELF",
          useKnown: true,
          answers: {},
          uploadIds: [],
          consents,
          paymentChoice: "CLINIC",
          remember: false,
        },
        { holdToken: h5.token, knownPatientId: last.patientId!, actor: { type: "PATIENT" } },
      ),
    ).rejects.toMatchObject({ code: "TOO_MANY_BOOKINGS" });
  });
});

describe("audit log is append-only", () => {
  it("rejects UPDATE and DELETE", async () => {
    await db.auditLog.create({ data: { actorType: "SYSTEM", action: "test", summary: "t" } });
    await expect(db.auditLog.updateMany({ data: { summary: "x" } })).rejects.toThrow();
    await expect(db.auditLog.deleteMany({})).rejects.toThrow();
    expect(sha256Hex("x")).toHaveLength(64);
  });
});
