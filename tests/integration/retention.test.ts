import { describe, expect, it } from "vitest";
import { db } from "@/server/infra/db";
import { encryptJson } from "@/server/infra/crypto";
import { runRetention } from "@/server/domain/privacy/retention";

describe("retention (M5)", () => {
  it("purges health answers and uploads of abandoned bookings after 30 days, keeps confirmed ones", async () => {
    const loc =
      (await db.location.findFirst({ where: { active: true }, orderBy: { sort: "asc" } })) ??
      (await db.location.create({
        data: {
          slug: "ret",
          name: "Ret",
          addressLine1: "x",
          town: "W",
          eircode: "X91 W68E",
          email: "r@example.test",
        },
      }));
    const doc = await db.doctor.create({ data: { slug: "dr-ret", name: "Dr Ret" } });
    const svc = await db.service.create({ data: { slug: "ret-svc", name: "Ret" } });
    const pat = await db.patient.create({
      data: {
        firstName: "R",
        lastName: "T",
        dateOfBirth: new Date("1990-01-01"),
        sexAtBirth: "MALE",
        email: "ret@example.test",
        emailNormalized: "ret@example.test",
        mobile: "+353861111111",
        addressLine1: "a",
        town: "b",
        eircode: "X91 W68E",
      },
    });
    const q = await db.questionnaire.create({ data: { key: "ret-q", title: "Ret" } });
    const v = await db.questionnaireVersion.create({
      data: { questionnaireId: q.id, version: 1, status: "PUBLISHED" },
    });
    const mk = async (status: "EXPIRED" | "CONFIRMED", ref: string) => {
      const start = new Date(Date.now() - 40 * 86_400_000);
      const a = await db.appointment.create({
        data: {
          reference: ref,
          locationId: loc.id,
          serviceId: svc.id,
          doctorId: doc.id,
          patientId: pat.id,
          startsAt: start,
          endsAt: start,
          blockedUntil: start,
          status,
          serviceName: "Ret",
          durationMin: 15,
        },
      });
      const enc = encryptJson({ items: [] }, `QuestionnaireResponse:${a.id}:${v.id}`);
      await db.questionnaireResponse.create({
        data: {
          appointmentId: a.id,
          patientId: pat.id,
          versionId: v.id,
          answersEnc: enc.data,
          keyId: enc.keyId,
        },
      });
      await db.patientUpload.create({
        data: {
          appointmentId: a.id,
          patientId: pat.id,
          status: "CLEAN",
          storageKey: `uploads/test/${ref}.bin`,
          fileNameEnc: new Uint8Array([1]),
          mimeType: "image/jpeg",
          sizeBytes: 1,
          sha256: "x",
          keyId: "k2",
        },
      });
      await db.$executeRaw`UPDATE "Appointment" SET "updatedAt" = now() - interval '31 days' WHERE id = ${a.id}`;
      return a.id;
    };
    const abandoned = await mk("EXPIRED", "RM-RET001");
    const kept = await mk("CONFIRMED", "RM-RET002");
    const r = await runRetention();
    expect(r.abandonedBookings).toBeGreaterThanOrEqual(1);
    expect(await db.questionnaireResponse.count({ where: { appointmentId: abandoned } })).toBe(0);
    expect(await db.patientUpload.count({ where: { appointmentId: abandoned, deletedAt: null } })).toBe(0);
    expect(await db.questionnaireResponse.count({ where: { appointmentId: kept } })).toBe(1);
    expect(await db.patientUpload.count({ where: { appointmentId: kept, deletedAt: null } })).toBe(1);
  });
});
