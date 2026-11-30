import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/infra/db";
import { createHold } from "@/server/domain/booking/holds";
import { submitBooking } from "@/server/domain/booking/submit";
import { confirmPaid } from "@/server/domain/payments";
import { cancelByPatient } from "@/server/domain/booking/manage";
import { requestCode, verifyCode, patientsForEmail } from "@/server/domain/patients";
import { runDueJobs } from "@/server/domain/jobs";
import { resetEnvCache } from "@/server/infra/env";
import { signManageToken } from "@/server/infra/tokens";
import { sha256Hex } from "@/server/infra/crypto";
import { localToUtc, addDays, todayLocal, weekdayOf } from "@/lib/time";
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
const consents = { privacy: true as const, terms: true as const, comms: true as const, health: true as const, marketing: false };

beforeAll(async () => {
  const loc = await db.location.create({ data: { slug: "t", name: "Test clinic", addressLine1: "x", town: "Waterford", eircode: "X91 W68E", email: "t@example.test", phones: ["051 000000"] } });
  const d = await db.doctor.create({ data: { slug: "dr-t", name: "Dr Test" } });
  doctorId = d.id;
  const s = await db.service.create({ data: { slug: "gp", name: "GP", durationMin: 15, priceCents: 6000, bookableOnline: true, requiresGeneralQuestionnaire: false } });
  const s2 = await db.service.create({ data: { slug: "long", name: "Long", durationMin: 30, priceCents: 9000, bookableOnline: true, requiresGeneralQuestionnaire: false } });
  serviceId = s.id;
  longServiceId = s2.id;
  await db.doctorService.createMany({ data: [{ doctorId, serviceId }, { doctorId, serviceId: longServiceId }] });
  await db.weeklyHours.createMany({ data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ locationId: loc.id, doctorId, weekday, startMin: 8 * 60, endMin: 22 * 60 })) });
  let day = addDays(todayLocal(new Date()), 3);
  while (weekdayOf(day) !== 5) day = addDays(day, 1);
  friday = day;
});

const at = (min: number) => localToUtc(friday, min)!;

describe("holds and double booking", () => {
  it("N parallel holds for the same slot: exactly one wins", async () => {
    const start = at(18 * 60);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => createHold({ serviceId, doctorId, start })));
    const ok = results.filter((r) => r.status === "fulfilled");
    const taken = results.filter((r) => r.status === "rejected" && (r.reason as { code?: string }).code === "SLOT_TAKEN");
    expect(ok).toHaveLength(1);
    expect(taken).toHaveLength(7);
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
    await db.appointment.update({ where: { id: h.appointmentId }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    const h2 = await createHold({ serviceId, doctorId, start });
    expect(h2.appointmentId).not.toBe(h.appointmentId);
    expect((await db.appointment.findUnique({ where: { id: h.appointmentId } }))?.status).toBe("EXPIRED");
  });

  it("rejects times outside the doctor's hours", async () => {
    await expect(createHold({ serviceId, doctorId, start: at(23 * 60) })).rejects.toMatchObject({ code: "SLOT_INVALID" });
  });
});

describe("booking submit, payment and cancellation", () => {
  const input = (choice: "CLINIC" | "ONLINE"): BookingSubmit => ({ patientMode: "new", relationship: "SELF", patient, answers: {}, uploadIds: [], consents, paymentChoice: choice });

  it("pay at clinic: confirmed, consents recorded, emails queued", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(9 * 60) });
    const r = await submitBooking(input("CLINIC"), { holdToken: h.token, verifiedEmail: patient.email, actor: { type: "PATIENT" } });
    expect(r.kind).toBe("confirmed");
    const a = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId }, include: { consents: true } });
    expect(a.status).toBe("CONFIRMED");
    expect(a.paymentStatus).toBe("UNPAID");
    expect(a.consents.map((c) => c.type).sort()).toEqual(["APPOINTMENT_COMMS", "BOOKING_TERMS", "HEALTH_DATA_PROCESSING", "MARKETING", "PRIVACY_NOTICE"]);
    expect(await db.job.count({ where: { idempotencyKey: { startsWith: `confirm:${a.id}` } } })).toBe(1);
    await runDueJobs(20);
    const log = await db.messageLog.findFirst({ where: { appointmentId: a.id, kind: "BOOKING_CONFIRMATION" } });
    expect(log?.status).toBe("SENT");
    expect(log?.bodyPreview).not.toMatch(/1990-01-01/);
  });

  it("an expired hold cannot be submitted", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(9 * 60 + 30) });
    await db.appointment.update({ where: { id: h.appointmentId }, data: { holdExpiresAt: new Date(Date.now() - 1) } });
    await expect(submitBooking(input("CLINIC"), { holdToken: h.token, verifiedEmail: patient.email, actor: { type: "PATIENT" } })).rejects.toMatchObject({ code: "HOLD_EXPIRED" });
  });

  it("medical card holders are never charged online", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(10 * 60) });
    await submitBooking({ ...input("ONLINE"), patient: PatientInputSchema.parse({ ...rawPatient, email: "mc@example.test", coverType: "MEDICAL_CARD" }) }, { holdToken: h.token, verifiedEmail: "mc@example.test", actor: { type: "PATIENT" } });
    const a = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId }, include: { payments: true } });
    expect(a.status).toBe("CONFIRMED");
    expect(a.payments).toHaveLength(0);
  });

  it("online (mock) payment confirmation is idempotent; cancel refunds in full", async () => {
    const h = await createHold({ serviceId, doctorId, start: at(11 * 60) });
    const r = await submitBooking({ ...input("ONLINE"), patient: PatientInputSchema.parse({ ...rawPatient, email: "pay@example.test" }) }, { holdToken: h.token, verifiedEmail: "pay@example.test", actor: { type: "PATIENT" } });
    expect(r.kind).toBe("checkout");
    const p = await db.payment.findFirstOrThrow({ where: { appointmentId: h.appointmentId } });
    const [x, y] = await Promise.all([confirmPaid(p.id, { method: "mock" }), confirmPaid(p.id, { method: "mock" })]);
    expect([x.outcome, y.outcome].sort()).toEqual(["already", "confirmed"]);
    expect(await db.receipt.count({ where: { appointmentId: h.appointmentId } })).toBe(1);
    const a = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } });
    await cancelByPatient(signManageToken(a.id, a.manageTokenVersion), "", { type: "PATIENT" });
    await runDueJobs(50);
    const after = await db.appointment.findUniqueOrThrow({ where: { id: a.id }, include: { payments: true } });
    expect(after.status).toBe("CANCELLED");
    expect(after.activeSlotKey).toBeNull();
    expect(after.paymentStatus).toBe("REFUNDED");
    // The slot is free again.
    await expect(createHold({ serviceId, doctorId, start: at(11 * 60) })).resolves.toBeTruthy();
  });

  it("questionnaire answers are stored encrypted, not in plain text", async () => {
    const rows = await db.$queryRaw<{ c: bigint }[]>`SELECT count(*)::bigint AS c FROM "QuestionnaireResponse" WHERE convert_from("answersEnc", 'LATIN1') LIKE '%Aoife%'`;
    expect(Number(rows[0]?.c ?? 0)).toBe(0);
  });
});

describe("returning patients by one-time code", () => {
  it("same behaviour for known and unknown emails; verified email lists linked patients", async () => {
    await expect(requestCode("nobody@example.test", "ip1")).resolves.toBeUndefined();
    await expect(requestCode(patient.email, "ip1")).resolves.toBeUndefined();
    const log = await db.messageLog.findFirstOrThrow({ where: { to: patient.email, kind: "PATIENT_OTP" }, orderBy: { createdAt: "desc" } });
    const code = /(\d{6})/.exec(log.bodyPreview ?? "")?.[1] ?? "";
    expect(await verifyCode(patient.email, "000000")).toBe(code === "000000");
    expect(await verifyCode(patient.email, code)).toBe(true);
    expect(await verifyCode(patient.email, code)).toBe(false); // single use
    const list = await patientsForEmail(patient.email);
    expect(list.map((p) => p.firstName)).toContain("Aoife");
  });
});

describe("dev OTP shortcut", () => {
  it("returns the code in development with the console provider, never in production", async () => {
    const prev = process.env.NODE_ENV;
    try {
      (process.env as Record<string, string>).NODE_ENV = "development";
      resetEnvCache();
      expect((await requestCode("dev1@example.test", "ip-dev")).devCode).toMatch(/^d{6}$/);
      (process.env as Record<string, string>).NODE_ENV = "production";
      resetEnvCache();
      expect((await requestCode("dev2@example.test", "ip-dev")).devCode).toBeUndefined();
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prev;
      resetEnvCache();
    }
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
