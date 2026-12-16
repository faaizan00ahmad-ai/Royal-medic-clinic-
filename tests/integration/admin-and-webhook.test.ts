import { irishPublicHolidays } from "@/lib/irishHolidays";
import { beforeAll, describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { db } from "@/server/infra/db";
import { encryptJson, sha256Hex } from "@/server/infra/crypto";
import { createHold } from "@/server/domain/booking/holds";
import { submitBooking } from "@/server/domain/booking/submit";
import {
  cancelBookingsInClosure,
  listAppointments,
  searchPatients,
  setAppointmentStatus,
} from "@/server/domain/booking/staff";
import {
  addClosure,
  closureClashes,
  upcomingClosureClashes,
  DoctorSchema,
  saveDoctor,
  saveWeeklyHours,
  setServiceBookable,
} from "@/server/domain/admin-catalogue";
import { confirmMockPayment, handleStripeEvent } from "@/server/domain/payments";
import { createQuestionnaire, getDraftView, saveDraftFor } from "@/server/domain/questionnaires/builder";
import { buildClinicalPacket } from "@/server/domain/clinical";
import { exportCsv, subjectAccessZip } from "@/server/domain/privacy/admin";
import { inviteStaff } from "@/server/domain/staff/users";
import { appointmentValues, renderEmail } from "@/server/domain/notifications";
import { runDueJobs } from "@/server/domain/jobs";
import { PatientInputSchema } from "@/lib/schemas/patient";
import { addDays, localToUtc, todayLocal, weekdayOf } from "@/lib/time";
import type { Actor, StaffUser } from "@/server/domain/audit";

let serviceId = "";
let d1 = "";
let d2 = "";
let day = "";
const consents = {
  emergency: true as const,
  privacy: true as const,
  terms: true as const,
  comms: true as const,
  health: true as const,
  marketing: false,
};
const users: Record<string, StaffUser> = {};
const as = (k: string): Actor => ({ type: "USER", user: users[k]! });
const at = (m: number, d = day) => localToUtc(d, m)!;
const patient = (email: string) =>
  PatientInputSchema.parse({
    firstName: "Nora",
    lastName: "Quinn",
    dateOfBirth: "1977-07-07",
    sexAtBirth: "FEMALE",
    mobile: "086 333 4444",
    email,
    addressLine1: "3 Mall",
    town: "Waterford",
    eircode: "X91 W68E",
  });

beforeAll(async () => {
  const loc =
    (await db.location.findFirst({ where: { active: true }, orderBy: { sort: "asc" } })) ??
    (await db.location.create({
      data: {
        slug: "aw",
        name: "AW",
        addressLine1: "x",
        town: "Waterford",
        eircode: "X91 W68E",
        email: "aw@example.test",
      },
    }));
  d1 = (await db.doctor.create({ data: { slug: "dr-aw1", name: "Dr One" } })).id;
  d2 = (await db.doctor.create({ data: { slug: "dr-aw2", name: "Dr Two" } })).id;
  serviceId = (
    await db.service.create({
      data: {
        slug: "aw-gp",
        name: "AW GP",
        durationMin: 30,
        priceCents: 6000,
        bookableOnline: true,
        requiresGeneralQuestionnaire: false,
      },
    })
  ).id;
  await db.doctorService.createMany({
    data: [
      { doctorId: d1, serviceId },
      { doctorId: d2, serviceId },
    ],
  });
  await db.weeklyHours.createMany({
    data: [d1, d2].flatMap((doctorId) =>
      [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        locationId: loc.id,
        doctorId,
        weekday,
        startMin: 0,
        endMin: 24 * 60,
      })),
    ),
  });
  const roles = [
    ["owner", "OWNER", null],
    ["admin", "ADMIN", null],
    ["reception", "RECEPTION", null],
    ["doc1", "DOCTOR", d1],
    ["doc2", "DOCTOR", d2],
  ] as const;
  for (const [k, role, doctorId] of roles) {
    const u = await db.user.create({ data: { email: `${k}@aw.test`, name: k, role, doctorId } });
    users[k] = { id: u.id, name: u.name, email: u.email, role: u.role, doctorId: u.doctorId };
  }
  day = addDays(todayLocal(new Date()), 6);
  const holiday = (d: string) => irishPublicHolidays(Number(d.slice(0, 4))).some((h) => h.date === d);
  while (weekdayOf(day) !== 2 || holiday(day)) day = addDays(day, 1);
});

async function book(
  email: string,
  startMin: number,
  doctorId = d1,
  choice: "CLINIC" | "ONLINE" = "CLINIC",
  d = day,
) {
  const h = await createHold({ serviceId, doctorId, start: at(startMin, d) });
  await submitBooking(
    {
      relationship: "SELF",
      useKnown: false,
      patient: patient(email),
      answers: {},
      uploadIds: [],
      consents,
      paymentChoice: choice,
      remember: false,
    },
    { holdToken: h.token, actor: { type: "PATIENT" } },
  );
  return h;
}

describe("Stripe webhook events (M3)", () => {
  const ev = (id: string, type: string, sessionId: string): Stripe.Event =>
    ({ id, type, data: { object: { id: sessionId, payment_status: "paid" } } }) as unknown as Stripe.Event;

  it("duplicate events are processed once; expired-after-completed is a no-op", async () => {
    const h = await book("wh1@example.test", 8 * 60, d1, "ONLINE");
    const p = await db.payment.findFirstOrThrow({ where: { appointmentId: h.appointmentId } });
    const sid = p.stripeCheckoutSessionId!;
    expect(await handleStripeEvent(ev("evt_1", "checkout.session.completed", sid))).toBe("processed");
    expect(await handleStripeEvent(ev("evt_1", "checkout.session.completed", sid))).toBe("duplicate");
    expect(await handleStripeEvent(ev("evt_2", "checkout.session.completed", sid))).toBe("processed");
    await handleStripeEvent(ev("evt_3", "checkout.session.expired", sid)); // late, out of order
    const a = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } });
    expect(a.status).toBe("CONFIRMED");
    expect(await db.receipt.count({ where: { appointmentId: a.id } })).toBe(1);
  });

  it("completed after expired re-acquires the still-free slot (late payment)", async () => {
    const h = await book("wh2@example.test", 9 * 60, d1, "ONLINE");
    const p = await db.payment.findFirstOrThrow({ where: { appointmentId: h.appointmentId } });
    await handleStripeEvent(ev("evt_4", "checkout.session.expired", p.stripeCheckoutSessionId!));
    expect((await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } })).status).toBe(
      "EXPIRED",
    );
    await handleStripeEvent(ev("evt_5", "checkout.session.completed", p.stripeCheckoutSessionId!));
    expect((await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } })).status).toBe(
      "CONFIRMED",
    );
  });

  it("mock checkout only completes for the browser holding the booking (V-3)", async () => {
    const h = await book("wh3@example.test", 10 * 60, d1, "ONLINE");
    const p = await db.payment.findFirstOrThrow({ where: { appointmentId: h.appointmentId } });
    await expect(confirmMockPayment(p.id, undefined)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(confirmMockPayment(p.id, "someone-elses-token")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect((await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } })).holdTokenHash).toBe(
      sha256Hex(h.token),
    );
    await expect(confirmMockPayment(p.id, h.token)).resolves.toMatchObject({ outcome: "confirmed" });
  });
});

describe("roles and scoping (M3)", () => {
  it("wrong roles are refused by admin domain operations", async () => {
    await expect(exportCsv(as("reception"), "patients")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(exportCsv(as("doc1"), "appointments")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(subjectAccessZip(as("reception"), "x")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listAppointments({ type: "PATIENT" }, { from: day, to: day })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("a DOCTOR sees only their own appointments and clinical data; ADMIN and RECEPTION get no clinical data", async () => {
    const own = await book("own@example.test", 11 * 60, d1);
    const other = await book("other@example.test", 11 * 60, d2);
    const list1 = await listAppointments(as("doc1"), { from: day, to: day });
    expect(list1.every((a) => a.doctorId === d1)).toBe(true);
    expect(list1.some((a) => a.id === other.appointmentId)).toBe(false);
    await expect(buildClinicalPacket(as("doc1"), own.appointmentId, "view")).resolves.toBeTruthy();
    await expect(buildClinicalPacket(as("doc1"), other.appointmentId, "view")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(buildClinicalPacket(as("admin"), own.appointmentId, "view")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(buildClinicalPacket(as("reception"), own.appointmentId, "view")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("emails never contain health answers or the date of birth (NFR-07)", async () => {
    const h = await book("mail@example.test", 12 * 60, d1);
    const q = await db.questionnaire.create({ data: { key: "aw-q", title: "AW" } });
    const v = await db.questionnaireVersion.create({
      data: { questionnaireId: q.id, version: 1, status: "PUBLISHED" },
    });
    const a0 = await db.appointment.findUniqueOrThrow({ where: { id: h.appointmentId } });
    const enc = encryptJson(
      { items: [{ label: "Reason", value: "SECRET-SYMPTOM" }] },
      `QuestionnaireResponse:${a0.id}:${v.id}`,
    );
    await db.questionnaireResponse.create({
      data: {
        appointmentId: a0.id,
        patientId: a0.patientId!,
        versionId: v.id,
        answersEnc: enc.data,
        keyId: enc.keyId,
      },
    });
    const a = await db.appointment.findUniqueOrThrow({
      where: { id: h.appointmentId },
      include: {
        patient: true,
        doctor: true,
        location: true,
        service: true,
        bookedByContact: true,
        payments: true,
      },
    });
    for (const kind of [
      "BOOKING_CONFIRMATION",
      "REMINDER_24H",
      "REMINDER_2H",
      "RESCHEDULED",
      "CANCELLED",
    ] as const) {
      const r = await renderEmail(kind, appointmentValues(a));
      for (const text of [r.subject, r.text, r.html]) expect(text).not.toMatch(/SECRET-SYMPTOM|1977|07\/07/);
    }
  });
});

describe("persona fixes", () => {
  it("D-19: shortening hours lists upcoming bookings now outside them", async () => {
    const h = await book("hrs@example.test", 20 * 60, d2);
    const r = await saveWeeklyHours(
      as("owner"),
      d2,
      [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMin: 8 * 60, endMin: 12 * 60 })),
    );
    expect(r.outside.map((x) => x.id)).toContain(h.appointmentId);
    // restore all-day hours for later tests
    await saveWeeklyHours(
      as("owner"),
      d2,
      [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMin: 0, endMin: 1440 })),
    );
  });

  it("D-08: a doctor cannot be shown on the website without a Medical Council number", async () => {
    const input = DoctorSchema.parse({ name: "Dr New", showOnSite: true, bookableOnline: true });
    await expect(saveDoctor(as("owner"), null, input)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveDoctor(as("owner"), null, { ...input, imcNumber: "123456" })).resolves.toBeTruthy();
    await expect(saveDoctor(as("owner"), null, { ...input, showOnSite: false })).resolves.toBeTruthy();
  });

  it("BUG-4.1: a doctor profile already linked gives a clear conflict message", async () => {
    const p = inviteStaff(as("owner"), { name: "Dup", email: "dup@aw.test", role: "DOCTOR", doctorId: d1 });
    await expect(p).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(p).rejects.toThrow(/already linked/);
  });

  it("BUG-4.2: no-show only after the start; undo refused when the slot was re-booked", async () => {
    const future = await book("ns@example.test", 13 * 60, d1);
    await expect(setAppointmentStatus(as("owner"), future.appointmentId, "NO_SHOW")).rejects.toMatchObject({
      code: "CONFLICT",
    });
    // Yesterday (the engine won't book the past, so create the rows directly).
    const loc = await db.location.findFirstOrThrow();
    const mk = (min: number, ref: string, active: boolean) => {
      const start = localToUtc(addDays(todayLocal(new Date()), -1), min)!;
      const end = new Date(start.getTime() + 30 * 60_000);
      return db.appointment.create({
        data: {
          reference: ref,
          locationId: loc.id,
          serviceId,
          doctorId: d2,
          startsAt: start,
          endsAt: end,
          blockedUntil: end,
          status: "CONFIRMED",
          serviceName: "AW GP",
          durationMin: 30,
          activeSlotKey: active ? `${d2}|${start.toISOString()}` : null,
        },
      });
    };
    const first = await mk(10 * 60, "RM-NS0001", true);
    await setAppointmentStatus(as("owner"), first.id, "NO_SHOW");
    await mk(10 * 60 + 15, "RM-NS0002", true); // the freed time was re-booked
    await expect(setAppointmentStatus(as("owner"), first.id, "CONFIRMED")).rejects.toMatchObject({
      code: "SLOT_TAKEN",
    });
  });

  it("BUG-4.3/4.4: closure clashes use the exact local window; bulk cancel cancels and notifies", async () => {
    const d = addDays(day, 7);
    const evening = await book("c1@example.test", 18 * 60, d1, "CLINIC", d);
    const morning = await book("c2@example.test", 9 * 60, d1, "CLINIC", d);
    const nextDay = await book("c3@example.test", 18 * 60, d1, "CLINIC", addDays(d, 1));
    const r = await addClosure(as("owner"), {
      doctorId: d1,
      startDate: d,
      endDate: d,
      startMin: 17 * 60,
      endMin: 22 * 60,
      reason: "Ill",
      showOnSite: false,
    });
    const ids = (await closureClashes(r.id)).map((c) => c.id);
    expect(ids).toContain(evening.appointmentId);
    expect(ids).not.toContain(morning.appointmentId);
    expect(ids).not.toContain(nextDay.appointmentId);
    const res = await cancelBookingsInClosure(as("owner"), r.id, "Doctor unavailable");
    expect(res.cancelled).toBe(1);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: evening.appointmentId } })).status).toBe(
      "CANCELLED",
    );
    expect((await db.appointment.findUniqueOrThrow({ where: { id: morning.appointmentId } })).status).toBe(
      "CONFIRMED",
    );
    await runDueJobs(50);
    expect(
      await db.messageLog.count({ where: { appointmentId: evening.appointmentId, kind: "CANCELLED" } }),
    ).toBe(1);
  });

  it("BUG-4.6: opening a questionnaire does not create a draft; the first save does", async () => {
    const q = await createQuestionnaire(as("owner"), "Draft check");
    const count = () => db.questionnaireVersion.count({ where: { questionnaireId: q.id } });
    expect((await getDraftView(as("owner"), q.id)).versionId).toBeNull();
    await getDraftView(as("owner"), q.id);
    expect(await count()).toBe(0);
    const content = { sections: [{ title: "Questions", description: "", questions: [] }] };
    const id = await saveDraftFor(as("owner"), q.id, null, content);
    expect((await getDraftView(as("owner"), q.id)).versionId).toBe(id);
    await saveDraftFor(as("owner"), q.id, id, content);
    expect(await count()).toBe(1);
  });

  it("V-7: a doctor sees and bulk-cancels only their own patients inside closures", async () => {
    const d = addDays(day, 21);
    const mine = await book("v7a@example.test", 10 * 60, d1, "CLINIC", d);
    const theirs = await book("v7b@example.test", 10 * 60, d2, "CLINIC", d);
    const clinic = await addClosure(as("owner"), {
      doctorId: null,
      startDate: d,
      endDate: d,
      startMin: null,
      endMin: null,
      reason: "Clinic shut",
      showOnSite: false,
    });
    const other = await addClosure(as("owner"), {
      doctorId: d2,
      startDate: d,
      endDate: d,
      startMin: null,
      endMin: null,
      reason: "Leave",
      showOnSite: false,
    });
    const banner = await upcomingClosureClashes(as("doc1"));
    const seen = banner.flatMap((g) => g.appointments.map((a) => a.id));
    expect(seen).toContain(mine.appointmentId);
    expect(seen).not.toContain(theirs.appointmentId);
    await expect(cancelBookingsInClosure(as("doc1"), clinic.id, "x")).rejects.toThrow();
    await expect(cancelBookingsInClosure(as("doc1"), other.id, "x")).rejects.toThrow();
    for (const id of [mine.appointmentId, theirs.appointmentId])
      expect((await db.appointment.findUniqueOrThrow({ where: { id } })).status).toBe("CONFIRMED");
    const own = await addClosure(as("doc1"), {
      doctorId: d1,
      startDate: d,
      endDate: d,
      startMin: null,
      endMin: null,
      reason: "Ill",
      showOnSite: false,
    });
    expect(own.clashes.map((c) => c.id)).toEqual([mine.appointmentId]);
    const res = await cancelBookingsInClosure(as("doc1"), own.id, "Doctor unavailable");
    expect(res.cancelled).toBe(1);
    expect((await db.appointment.findUniqueOrThrow({ where: { id: theirs.appointmentId } })).status).toBe(
      "CONFIRMED",
    );
  });
});

describe("admin quick actions", () => {
  it("toggles online booking, refuses without a price, and checks roles", async () => {
    const free = await db.service.create({
      data: { slug: "aw-free", name: "AW Free", durationMin: 15, priceCents: null, bookableOnline: false },
    });
    await expect(setServiceBookable(as("admin"), free.id, true)).rejects.toThrow();
    await expect(setServiceBookable(as("reception"), serviceId, false)).rejects.toThrow();
    await setServiceBookable(as("admin"), serviceId, false);
    expect((await db.service.findUniqueOrThrow({ where: { id: serviceId } })).bookableOnline).toBe(false);
    await setServiceBookable(as("admin"), serviceId, true);
    expect((await db.service.findUniqueOrThrow({ where: { id: serviceId } })).bookableOnline).toBe(true);
    expect(await db.auditLog.count({ where: { entityId: serviceId } })).toBeGreaterThanOrEqual(2);
  });

  it("finds patients by date of birth typed the Irish way", async () => {
    await book("dob@aw.test", 21 * 60);
    for (const q of ["07/07/1977", "7-7-1977", "1977-07-07"]) {
      const found = await searchPatients(as("reception"), q);
      expect(found.some((p) => p.email === "dob@aw.test")).toBe(true);
    }
    expect(await searchPatients(as("reception"), "31/02/1977")).toEqual([]);
  });
});
