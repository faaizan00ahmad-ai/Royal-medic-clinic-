import { beforeAll, describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { db } from "@/server/infra/db";
import { encryptJson } from "@/server/infra/crypto";
import { createHold } from "@/server/domain/booking/holds";
import { submitBooking } from "@/server/domain/booking/submit";
import { resolveKnownPatient } from "@/server/domain/patients";
import { subjectAccessZip } from "@/server/domain/privacy/admin";
import { PatientInputSchema } from "@/lib/schemas/patient";
import { addDays, localToUtc, todayLocal, weekdayOf } from "@/lib/time";
import type { Actor, StaffUser } from "@/server/domain/audit";

let serviceId = "";
let doctorId = "";
let day = "";
const consents = {
  emergency: true as const,
  privacy: true as const,
  terms: true as const,
  comms: true as const,
  health: true as const,
  marketing: false,
};
const raw = {
  firstName: "Siobhan",
  lastName: "Kelly",
  dateOfBirth: "1985-02-02",
  sexAtBirth: "FEMALE",
  mobile: "086 111 2222",
  email: "siobhan@example.test",
  addressLine1: "2 Quay",
  town: "Waterford",
  eircode: "X91 W68E",
};
const staff = (role: StaffUser["role"]): Actor => ({
  type: "USER",
  user: { id: `u-${role}`, name: role, email: `${role}@x.test`, role, doctorId: null },
});

beforeAll(async () => {
  for (const role of ["ADMIN", "OWNER", "RECEPTION"] as const)
    await db.user.create({
      data: { id: `u-${role}`, email: `${role.toLowerCase()}@rb.test`, name: role, role },
    });
  const loc =
    (await db.location.findFirst()) ??
    (await db.location.create({
      data: {
        slug: "rb",
        name: "RB clinic",
        addressLine1: "x",
        town: "Waterford",
        eircode: "X91 W68E",
        email: "rb@example.test",
      },
    }));
  const d = await db.doctor.create({ data: { slug: "dr-rb", name: "Dr RB" } });
  doctorId = d.id;
  const s = await db.service.create({
    data: {
      slug: "rb-gp",
      name: "RB GP",
      durationMin: 15,
      priceCents: 6000,
      bookableOnline: true,
      requiresGeneralQuestionnaire: false,
    },
  });
  serviceId = s.id;
  await db.doctorService.create({ data: { doctorId, serviceId } });
  await db.weeklyHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      locationId: loc.id,
      doctorId,
      weekday,
      startMin: 8 * 60,
      endMin: 22 * 60,
    })),
  });
  day = addDays(todayLocal(new Date()), 5);
  while (weekdayOf(day) !== 3) day = addDays(day, 1);
});
const at = (m: number) => localToUtc(day, m)!;

describe("B1: no remember-device token after a silent match", () => {
  it("issues a token for a newly created patient, but not when the details silently matched an existing record", async () => {
    const h1 = await createHold({ serviceId, doctorId, start: at(9 * 60) });
    const first = await submitBooking(
      {
        relationship: "SELF",
        useKnown: false,
        patient: PatientInputSchema.parse(raw),
        answers: {},
        uploadIds: [],
        consents,
        paymentChoice: "CLINIC",
        remember: true,
      },
      { holdToken: h1.token, actor: { type: "PATIENT" } },
    );
    expect(first.deviceToken).toBeTruthy(); // new record created by this booker

    // An attacker who knows email + DOB + surname books with "remember me" ticked.
    const h2 = await createHold({ serviceId, doctorId, start: at(10 * 60) });
    const attacker = await submitBooking(
      {
        relationship: "SELF",
        useKnown: false,
        patient: PatientInputSchema.parse({ ...raw, mobile: "087 999 9999", addressLine1: "Elsewhere" }),
        answers: {},
        uploadIds: [],
        consents,
        paymentChoice: "CLINIC",
        remember: true,
      },
      { holdToken: h2.token, actor: { type: "PATIENT" } },
    );
    expect(attacker.deviceToken).toBeUndefined();
    expect(JSON.stringify(attacker)).not.toMatch(/Siobhan|Kelly|2 Quay|111 2222/);
    // Without a device token or book-again link, "Update my details" has nothing to return.
    expect(await resolveKnownPatient(undefined, undefined)).toBeNull();
    expect(await resolveKnownPatient("not-a-real-token-but-long-enough-xx", undefined)).toBeNull();
  });
});

describe("B2: subject-access export respects clinical permission", () => {
  it("ADMIN gets demographics only; OWNER also gets health answers and documents", async () => {
    const p = await db.patient.findFirstOrThrow({ where: { emailNormalized: "siobhan@example.test" } });
    const appt = await db.appointment.findFirstOrThrow({ where: { patientId: p.id } });
    const q = await db.questionnaire.create({ data: { key: "rb-q", title: "RB questions" } });
    const v = await db.questionnaireVersion.create({
      data: { questionnaireId: q.id, version: 1, status: "PUBLISHED" },
    });
    const enc = encryptJson(
      {
        items: [{ label: "Main reason", value: "SECRET-HEALTH-ANSWER", valueLabel: "SECRET-HEALTH-ANSWER" }],
      },
      `QuestionnaireResponse:${appt.id}:${v.id}`,
    );
    await db.questionnaireResponse.create({
      data: {
        appointmentId: appt.id,
        patientId: p.id,
        versionId: v.id,
        answersEnc: enc.data,
        keyId: enc.keyId,
      },
    });

    const asAdmin = await subjectAccessZip(staff("ADMIN"), p.id);
    const adminJson = strFromU8(unzipSync(asAdmin.zip)["patient-data.json"]!);
    expect(asAdmin.clinicalIncluded).toBe(false);
    expect(adminJson).not.toContain("SECRET-HEALTH-ANSWER");
    expect(adminJson).toContain("clinicalSectionsOmitted");
    expect(adminJson).toContain("Siobhan");

    const asOwner = await subjectAccessZip(staff("OWNER"), p.id);
    expect(asOwner.clinicalIncluded).toBe(true);
    expect(strFromU8(unzipSync(asOwner.zip)["patient-data.json"]!)).toContain("SECRET-HEALTH-ANSWER");

    await expect(subjectAccessZip(staff("RECEPTION"), p.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
