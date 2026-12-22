import "server-only";
/** booking.submit (architecture.md §5.7): one transaction from HELD to CONFIRMED / PENDING_PAYMENT. */
import { db, type Prisma } from "@/server/infra/db";
import { encryptJson, sha256Hex } from "@/server/infra/crypto";
import { getSetting } from "@/server/infra/settings";
import {
  ageBand,
  answerLabel,
  highestSeverity,
  validateAnswers,
  type FlagHit,
} from "@/lib/questionnaire/evaluate";
import type { BookingSubmit } from "@/lib/schemas/booking";
import { ageOn, todayLocal } from "@/lib/time";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import {
  changedFields,
  findMatchingPatient,
  issueDeviceToken,
  linkContact,
  mergeIntoMatched,
  normEmail,
  storedPatientPrefill,
  upsertPatient,
} from "../patients";
import { PatientInputSchema, type PatientInput } from "@/lib/schemas/patient";
import { audit as auditLog } from "../audit";
import { resolveForService } from "../questionnaires/resolve";
import { enqueueConfirmation, manageUrl } from "../notifications";
import { onlinePaymentsEnabled, startCheckout } from "../payments";
import { paymentProvider } from "../payments/provider";

export interface SubmitContext {
  holdToken: string;
  actor: Actor;
  /** Patient recognised by a remembered-device cookie or a Book-again link (resolved server-side). */
  knownPatientId?: string;
}

/** deviceToken is set only when the patient opted in to "remember my details on this device". */
export type SubmitResult = ({ kind: "confirmed"; manageUrl: string } | { kind: "checkout"; url: string }) & {
  deviceToken?: string;
};

export async function submitBooking(input: BookingSubmit, ctx: SubmitContext): Promise<SubmitResult> {
  const now = new Date();
  const hold = await db.appointment.findFirst({
    where: { holdTokenHash: sha256Hex(ctx.holdToken), status: "HELD" },
    include: { service: true },
  });
  if (!hold || !hold.holdExpiresAt || hold.holdExpiresAt <= now) throw new DomainError("HOLD_EXPIRED");

  // Patient details: typed in the form, or the stored record of a recognised patient.
  let patient: PatientInput;
  if (input.patient) patient = input.patient;
  else if (ctx.knownPatientId) {
    const stored = PatientInputSchema.safeParse(await storedPatientPrefill(ctx.knownPatientId));
    if (!stored.success)
      throw new DomainError(
        "VALIDATION",
        "Some of your saved details are incomplete. Please choose “Update my details” and check them.",
      );
    patient = stored.data;
  } else throw new DomainError("VALIDATION", "Please enter the patient's details.");

  // The booking contact receives the emails: the patient, or for someone else the guardian email if given.
  const email = normEmail(
    input.relationship !== "SELF" && patient.guardianEmail ? patient.guardianEmail : patient.email,
  );

  // Server-authoritative questionnaire validation against the resolved published versions.
  const ageYears = ageOn(patient.dateOfBirth, todayLocal(now));
  const ctxValues = { sexAtBirth: patient.sexAtBirth, ageYears, ageBand: ageBand(ageYears) };
  const questionnaires = await resolveForService(hold.serviceId);
  const validated = questionnaires.map((q) => ({
    q,
    res: validateAnswers(q.sections, input.answers[q.versionId] ?? {}, ctxValues),
  }));
  const errors = Object.fromEntries(
    validated.flatMap(({ q, res }) => Object.entries(res.errors).map(([k, v]) => [`${q.versionId}.${k}`, v])),
  );
  if (Object.keys(errors).length)
    throw new DomainError("VALIDATION", "Please answer the required health questions", errors);

  // Uploads referenced by FILE answers must belong to this hold and be clean.
  // Only FILE answers hold upload ids (MULTI answers are arrays too).
  const fileIds = validated.flatMap(({ q, res }) => {
    const fileKeys = new Set(
      q.sections
        .flatMap((s) => s.questions)
        .filter((x) => x.type === "FILE")
        .map((x) => x.key),
    );
    return Object.entries(res.clean).flatMap(([k, v]) => (fileKeys.has(k) && Array.isArray(v) ? v : []));
  });
  const wantedUploads = [...new Set([...input.uploadIds, ...fileIds])];
  if (wantedUploads.length) {
    const ok = await db.patientUpload.count({
      where: { id: { in: wantedUploads }, appointmentId: hold.id, status: "CLEAN", deletedAt: null },
    });
    if (ok !== wantedUploads.length)
      throw new DomainError(
        "VALIDATION",
        "One of the uploaded files could not be found. Please upload it again.",
      );
  }

  const [booking, policies] = await Promise.all([getSetting("booking"), getSetting("policies")]);
  const medicalCard = patient.coverType === "MEDICAL_CARD" || patient.coverType === "GP_VISIT_CARD";
  let price = hold.service.priceCents ?? 0;
  if (medicalCard && booking.medicalCardMode === "FREE") price = 0;
  let choice = input.paymentChoice;
  if (medicalCard || price === 0) choice = "CLINIC"; // medical-card path never charges online
  if (hold.service.paymentMode === "CLINIC_ONLY") choice = "CLINIC";
  if (hold.service.paymentMode === "ONLINE_ONLY" && !medicalCard && price > 0) choice = "ONLINE";
  if (!onlinePaymentsEnabled()) choice = "CLINIC"; // live without Stripe: pay at the clinic

  let deviceToken: string | undefined;
  const appointmentId = await db.$transaction(async (tx) => {
    // Re-check the hold inside the transaction (it may have expired or been reused meanwhile).
    const fresh = await tx.appointment.findUnique({ where: { id: hold.id } });
    if (!fresh || fresh.status !== "HELD" || !fresh.holdExpiresAt || fresh.holdExpiresAt <= new Date())
      throw new DomainError("HOLD_EXPIRED");

    // Who is the patient?
    //  - recognised (device cookie / book-again link): use that record; apply edits only if they opened "Update my details";
    //  - resubmit after a payment-provider failure: the same browser typed these details a moment ago;
    //  - otherwise silent match (email + DOB + surname, nothing echoed back): never overwrite stored mandatory
    //    contact details, fill empty optional fields, and leave a note for reception about differences.
    let patientId: string;
    // B1: a remember-device token may only be issued for a record created in this booking or a
    // patient already recognised by a device token / Book-again link, never after a silent match.
    let mayRemember = false;
    let receptionNote: string | null = null;
    if (ctx.knownPatientId) {
      patientId = ctx.knownPatientId;
      mayRemember = true;
      if (input.patient) {
        const changed = await changedFields(tx, patientId, patient);
        await upsertPatient(tx, patient, patientId);
        if (changed.length)
          await auditLog(tx, ctx.actor, "patient.updated_by_booking", {
            entityType: "Patient",
            entityId: patientId,
            summary: "Returning patient updated their details while booking",
            meta: { changed },
          });
      }
    } else if (fresh.patientId) {
      // Retry after a cancelled checkout or a payment-provider failure (the hold went back to HELD
      // with its patientId). C1: only a record this hold itself created may be overwritten; one that
      // was silently matched keeps the silent-match rules, or a stranger could rewrite a patient's
      // identity by cancelling checkout and resubmitting.
      const existing = await tx.patient.findUnique({
        where: { id: fresh.patientId },
        select: { createdAt: true, _count: { select: { appointments: true } } },
      });
      const ownedByThisHold =
        !!existing && existing.createdAt >= fresh.createdAt && existing._count.appointments <= 1;
      if (ownedByThisHold) {
        patientId = await upsertPatient(tx, patient, fresh.patientId);
        mayRemember = true;
      } else {
        patientId = fresh.patientId;
        const differs = await mergeIntoMatched(tx, patientId, patient);
        if (differs.length)
          receptionNote = `Patient entered different ${differs.join(", ")} when booking online: please confirm at reception.`;
      }
    } else {
      const matchedId = await findMatchingPatient(tx, patient);
      if (matchedId) {
        patientId = matchedId;
        const differs = await mergeIntoMatched(tx, matchedId, patient);
        if (differs.length)
          receptionNote = `Patient entered different ${differs.join(", ")} when booking online: please confirm at reception.`;
      } else {
        patientId = await upsertPatient(tx, patient);
        mayRemember = true;
      }
    }
    const active = await tx.appointment.count({
      where: {
        patientId,
        id: { not: hold.id },
        status: { in: ["PENDING_PAYMENT", "CONFIRMED"] },
        startsAt: { gt: new Date() },
      },
    });
    if (active >= booking.maxActiveBookingsPerPatient) {
      // V-10: only a recognised patient (device cookie / Book-again link) is told about the cap.
      // A silent match gets the same response as anyone else (no hint that a record exists, and
      // no way for a stranger to use up someone else's quota): the booking goes to reception to review.
      if (ctx.knownPatientId) throw new DomainError("TOO_MANY_BOOKINGS");
      const capNote = `Over the online limit: this patient already has ${active} upcoming appointment(s) (limit ${booking.maxActiveBookingsPerPatient}). Please review and contact the patient if needed.`;
      receptionNote = receptionNote ? `${receptionNote} ${capNote}` : capNote;
    }
    if (receptionNote)
      await tx.appointment.update({ where: { id: hold.id }, data: { staffNote: receptionNote } });
    deviceToken = input.remember && mayRemember ? await issueDeviceToken(tx, patientId) : undefined;
    await tx.questionnaireResponse.deleteMany({ where: { appointmentId: hold.id } });
    await tx.consentRecord.deleteMany({ where: { appointmentId: hold.id } });
    const relationship = input.relationship;
    const contactName =
      relationship === "SELF" ? `${patient.firstName} ${patient.lastName}` : (patient.guardianName ?? email);
    const contactId = await linkContact(tx, email, contactName, patientId, relationship);

    const consentRows: Prisma.ConsentRecordCreateManyInput[] = (
      [
        { type: "PRIVACY_NOTICE", granted: true, policyVersion: policies.privacyVersion },
        {
          type: "BOOKING_TERMS",
          granted: true,
          policyVersion: `${policies.termsVersion}|${policies.cancellationVersion}`,
        },
        // Emergency-notice acknowledgement (D-01). Stored as its own BOOKING_TERMS row with a marked
        // version until a dedicated ConsentType value is added in a future migration.
        {
          type: "BOOKING_TERMS",
          granted: true,
          policyVersion: `emergency-notice-acknowledged|${policies.termsVersion}`,
        },
        { type: "APPOINTMENT_COMMS", granted: true, policyVersion: policies.privacyVersion },
        { type: "HEALTH_DATA_PROCESSING", granted: true, policyVersion: policies.privacyVersion },
        { type: "MARKETING", granted: input.consents.marketing, policyVersion: policies.privacyVersion },
      ] as const
    ).map((c) => ({ ...c, patientId, appointmentId: hold.id, contactId, source: "booking" }));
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
      const enc = encryptJson(
        { v: q.versionId, locale: "en", items, flags },
        `QuestionnaireResponse:${hold.id}:${q.versionId}`,
      );
      await tx.questionnaireResponse.create({
        data: {
          appointmentId: hold.id,
          patientId,
          versionId: q.versionId,
          answersEnc: enc.data,
          keyId: enc.keyId,
          flagSeverity: highestSeverity(flags),
        },
      });
    }
    if (wantedUploads.length)
      await tx.patientUpload.updateMany({ where: { id: { in: wantedUploads } }, data: { patientId } });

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
        data: {
          ...base,
          status: "CONFIRMED",
          paymentStatus: price === 0 ? "NOT_REQUIRED" : "UNPAID",
          holdTokenHash: null,
          holdExpiresAt: null,
          confirmedAt: new Date(),
        },
      });
      await tx.patient.update({ where: { id: patientId }, data: { lastClinicalContactAt: new Date() } });
      await enqueueConfirmation(tx, { id: hold.id, startsAt: hold.startsAt });
    } else {
      await tx.appointment.update({
        where: { id: hold.id },
        data: { ...base, status: "PENDING_PAYMENT", paymentStatus: "PENDING" },
      });
      await tx.payment.create({
        data: {
          appointmentId: hold.id,
          provider: paymentProvider().name,
          status: "PENDING",
          amountCents: price,
        },
      });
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
        db.appointment.update({
          where: { id: appointmentId },
          data: { status: "HELD", paymentStatus: "UNPAID" },
        }),
      ]);
      if (e instanceof DomainError) throw e;
      throw new DomainError("PAYMENT_UNAVAILABLE");
    }
  }
  const a = await db.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    select: { manageTokenVersion: true },
  });
  return {
    kind: "confirmed",
    manageUrl: `${manageUrl(appointmentId, a.manageTokenVersion)}?booked=1`,
    deviceToken,
  };
}
