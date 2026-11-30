import "server-only";
/** booking.submit (architecture.md §5.7): one transaction from HELD to CONFIRMED / PENDING_PAYMENT. */
import { db, type Prisma } from "@/server/infra/db";
import { encryptJson, sha256Hex } from "@/server/infra/crypto";
import { getSetting } from "@/server/infra/settings";
import { answerLabel, highestSeverity, validateAnswers, type FlagHit } from "@/lib/questionnaire/evaluate";
import type { BookingSubmit } from "@/lib/schemas/booking";
import { ageOn, todayLocal } from "@/lib/time";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { changedFields, findMatchingPatient, issueDeviceToken, linkContact, normEmail, upsertPatient } from "../patients";
import { audit as auditLog } from "../audit";
import { resolveForService } from "../questionnaires/resolve";
import { enqueueConfirmation, manageUrl } from "../notifications";
import { startCheckout } from "../payments";
import { paymentProvider } from "../payments/provider";

export interface SubmitContext {
  holdToken: string;
  actor: Actor;
}

/** deviceToken is set only when the patient opted in to "remember my details on this device". */
export type SubmitResult = ({ kind: "confirmed"; manageUrl: string } | { kind: "checkout"; url: string }) & { deviceToken?: string };

export async function submitBooking(input: BookingSubmit, ctx: SubmitContext): Promise<SubmitResult> {
  const now = new Date();
  const hold = await db.appointment.findFirst({
    where: { holdTokenHash: sha256Hex(ctx.holdToken), status: "HELD" },
    include: { service: true },
  });
  if (!hold || !hold.holdExpiresAt || hold.holdExpiresAt <= now) throw new DomainError("HOLD_EXPIRED");

  // The booking contact receives the emails: the patient, or for someone else the guardian email if given.
  const email = normEmail(input.relationship !== "SELF" && input.patient.guardianEmail ? input.patient.guardianEmail : input.patient.email);

  // Server-authoritative questionnaire validation against the resolved published versions.
  const ctxValues = { sexAtBirth: input.patient.sexAtBirth, ageYears: ageOn(input.patient.dateOfBirth, todayLocal(now)) };
  const questionnaires = await resolveForService(hold.serviceId);
  const validated = questionnaires.map((q) => ({ q, res: validateAnswers(q.sections, input.answers[q.versionId] ?? {}, ctxValues) }));
  const errors = Object.fromEntries(validated.flatMap(({ q, res }) => Object.entries(res.errors).map(([k, v]) => [`${q.versionId}.${k}`, v])));
  if (Object.keys(errors).length) throw new DomainError("VALIDATION", "Please answer the required health questions", errors);

  // Uploads referenced by FILE answers must belong to this hold and be clean.
  const fileIds = validated.flatMap(({ res }) => Object.values(res.clean).filter(Array.isArray).flat() as string[]);
  const wantedUploads = [...new Set([...input.uploadIds, ...fileIds])];
  if (wantedUploads.length) {
    const ok = await db.patientUpload.count({ where: { id: { in: wantedUploads }, appointmentId: hold.id, status: "CLEAN", deletedAt: null } });
    if (ok !== wantedUploads.length) throw new DomainError("VALIDATION", "One of the uploaded files could not be found. Please upload it again.");
  }

  const [booking, policies] = await Promise.all([getSetting("booking"), getSetting("policies")]);
  const medicalCard = input.patient.coverType === "MEDICAL_CARD" || input.patient.coverType === "GP_VISIT_CARD";
  let price = hold.service.priceCents ?? 0;
  if (medicalCard && booking.medicalCardMode === "FREE") price = 0;
  let choice = input.paymentChoice;
  if (medicalCard || price === 0) choice = "CLINIC"; // medical-card path never charges online
  if (hold.service.paymentMode === "CLINIC_ONLY") choice = "CLINIC";
  if (hold.service.paymentMode === "ONLINE_ONLY" && !medicalCard && price > 0) choice = "ONLINE";

  let deviceToken: string | undefined;
  const appointmentId = await db.$transaction(async (tx) => {
    // Re-check the hold inside the transaction (it may have expired or been reused meanwhile).
    const fresh = await tx.appointment.findUnique({ where: { id: hold.id } });
    if (!fresh || fresh.status !== "HELD" || !fresh.holdExpiresAt || fresh.holdExpiresAt <= new Date()) throw new DomainError("HOLD_EXPIRED");

    // Silent match (email + DOB + surname): update the existing record, otherwise create one.
    // A resubmit after a payment-provider failure reuses the patient and replaces earlier answers.
    const matchedId = fresh.patientId ?? (await findMatchingPatient(tx, input.patient));
    const changed = matchedId ? await changedFields(tx, matchedId, input.patient) : [];
    const patientId = await upsertPatient(tx, input.patient, matchedId ?? undefined);
    if (matchedId && changed.length)
      await auditLog(tx, ctx.actor, "patient.updated_by_booking", { entityType: "Patient", entityId: patientId, summary: "Returning patient updated their details while booking", meta: { changed } });
    deviceToken = input.remember ? await issueDeviceToken(tx, patientId) : undefined;
    await tx.questionnaireResponse.deleteMany({ where: { appointmentId: hold.id } });
    await tx.consentRecord.deleteMany({ where: { appointmentId: hold.id } });
    const relationship = input.relationship;
    const contactName = relationship === "SELF" ? `${input.patient.firstName} ${input.patient.lastName}` : (input.patient.guardianName ?? email);
    const contactId = await linkContact(tx, email, contactName, patientId, relationship);

    const active = await tx.appointment.count({
      where: { patientId, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] }, startsAt: { gt: new Date() } },
    });
    if (active >= booking.maxActiveBookingsPerPatient) throw new DomainError("TOO_MANY_BOOKINGS");

    const consentRows: Prisma.ConsentRecordCreateManyInput[] = ([
      { type: "PRIVACY_NOTICE", granted: true, policyVersion: policies.privacyVersion },
      { type: "BOOKING_TERMS", granted: true, policyVersion: `${policies.termsVersion}|${policies.cancellationVersion}` },
      { type: "APPOINTMENT_COMMS", granted: true, policyVersion: policies.privacyVersion },
      { type: "HEALTH_DATA_PROCESSING", granted: true, policyVersion: policies.privacyVersion },
      { type: "MARKETING", granted: input.consents.marketing, policyVersion: policies.privacyVersion },
    ] as const).map((c) => ({ ...c, patientId, appointmentId: hold.id, contactId, source: "booking" }));
    await tx.consentRecord.createMany({ data: consentRows });
    await tx.patient.update({ where: { id: patientId }, data: { marketingOptIn: input.consents.marketing } });
    await tx.contact.update({ where: { id: contactId }, data: { marketingOptIn: input.consents.marketing } });

    for (const { q, res } of validated) {
      if (!Object.keys(res.clean).length) continue;
      const byKey = new Map(q.sections.flatMap((s) => s.questions).map((x) => [x.key, x]));
      const items = Object.entries(res.clean).map(([key, value]) => {
        const def = byKey.get(key)!;
        return { key, label: def.label, type: def.type, value, valueLabel: answerLabel(def, value) };
      });
      const flags: FlagHit[] = res.flags;
      const enc = encryptJson({ v: q.versionId, locale: "en", items, flags }, `QuestionnaireResponse:${hold.id}:${q.versionId}`);
      await tx.questionnaireResponse.create({
        data: { appointmentId: hold.id, patientId, versionId: q.versionId, answersEnc: enc.data, keyId: enc.keyId, flagSeverity: highestSeverity(flags) },
      });
    }
    if (wantedUploads.length) await tx.patientUpload.updateMany({ where: { id: { in: wantedUploads } }, data: { patientId } });

    const base = {
      patientId,
      bookedByContactId: contactId,
      priceCents: price,
      medicalCardDeclared: medicalCard,
      paymentChoice: choice,
    } satisfies Prisma.AppointmentUpdateInput | Prisma.AppointmentUncheckedUpdateInput;

    if (choice === "CLINIC") {
      await tx.appointment.update({
        where: { id: hold.id },
        data: { ...base, status: "CONFIRMED", paymentStatus: price === 0 ? "NOT_REQUIRED" : "UNPAID", holdTokenHash: null, holdExpiresAt: null, confirmedAt: new Date() },
      });
      await tx.patient.update({ where: { id: patientId }, data: { lastClinicalContactAt: new Date() } });
      await enqueueConfirmation(tx, { id: hold.id, startsAt: hold.startsAt });
    } else {
      await tx.appointment.update({ where: { id: hold.id }, data: { ...base, status: "PENDING_PAYMENT", paymentStatus: "PENDING" } });
      await tx.payment.create({ data: { appointmentId: hold.id, provider: paymentProvider().name, status: "PENDING", amountCents: price } });
    }
    await audit(tx, ctx.actor, "booking.created", {
      entityType: "Appointment",
      entityId: hold.id,
      summary: `Online booking ${hold.reference} (${choice === "CLINIC" ? "pay at clinic" : "online payment"})`,
    });
    return hold.id;
  });

  if (choice === "ONLINE") {
    try {
      return { kind: "checkout", url: await startCheckout(appointmentId), deviceToken };
    } catch (e) {
      // Payment provider down: put the booking back to HELD so the patient can choose pay at clinic.
      await db.$transaction([
        db.payment.updateMany({ where: { appointmentId, status: "PENDING" }, data: { status: "FAILED" } }),
        db.appointment.update({ where: { id: appointmentId }, data: { status: "HELD", paymentStatus: "UNPAID" } }),
      ]);
      if (e instanceof DomainError) throw e;
      throw new DomainError("PAYMENT_UNAVAILABLE");
    }
  }
  const a = await db.appointment.findUniqueOrThrow({ where: { id: appointmentId }, select: { manageTokenVersion: true } });
  return { kind: "confirmed", manageUrl: `${manageUrl(appointmentId, a.manageTokenVersion)}?booked=1`, deviceToken };
}
