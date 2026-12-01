import "server-only";
import { z } from "zod";
import { db } from "@/server/infra/db";
import { normaliseEircode, normalisePhone } from "@/lib/format";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan } from "../staff/permissions";

function scopeWhere(actor: Actor) {
  const user = assertCan(actor, "patients.view");
  return user.role === "DOCTOR" ? { appointments: { some: { doctorId: user.doctorId ?? "__none__" } } } : {};
}

export async function listRecentPatients(actor: Actor) {
  return db.patient.findMany({
    where: { anonymisedAt: null, ...scopeWhere(actor) },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true, mobile: true, email: true },
  });
}

export async function getPatientForStaff(actor: Actor, id: string) {
  const p = await db.patient.findFirst({
    where: { id, ...scopeWhere(actor) },
    include: {
      appointments: {
        where: { status: { notIn: ["HELD", "EXPIRED"] } },
        orderBy: { startsAt: "desc" },
        take: 50,
      },
    },
  });
  if (!p) throw new DomainError("NOT_FOUND");
  await audit(db, actor, "patient.view", {
    entityType: "Patient",
    entityId: id,
    summary: "Viewed a patient record",
  });
  return p;
}

export const DemographicsSchema = z.object({
  mobile: z
    .string()
    .transform(
      (v, c) => normalisePhone(v) ?? (c.addIssue({ code: "custom", message: "Invalid mobile" }), z.NEVER),
    ),
  email: z.string().trim().toLowerCase().email().or(z.literal("")),
  addressLine1: z.string().trim().max(120),
  addressLine2: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  town: z.string().trim().max(80),
  eircode: z
    .string()
    .trim()
    .transform((v, c) =>
      v ? (normaliseEircode(v) ?? (c.addIssue({ code: "custom", message: "Invalid Eircode" }), z.NEVER)) : "",
    ),
  gpName: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => v || null),
  gpPractice: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
});

export async function updateDemographics(
  actor: Actor,
  id: string,
  input: z.infer<typeof DemographicsSchema>,
) {
  assertCan(actor, "patients.edit");
  const p = await db.patient.findFirst({ where: { id, ...scopeWhere(actor) } });
  if (!p || p.anonymisedAt) throw new DomainError("NOT_FOUND");
  const changed = (Object.keys(input) as (keyof typeof input)[]).filter(
    (k) => (p[k] ?? "") !== (input[k] ?? ""),
  );
  await db.$transaction(async (tx) => {
    await tx.patient.update({ where: { id }, data: { ...input, emailNormalized: input.email } });
    await audit(tx, actor, "patient.update", {
      entityType: "Patient",
      entityId: id,
      summary: "Updated patient contact details",
      meta: { changed },
    });
  });
}
