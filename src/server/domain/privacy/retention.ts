import "server-only";
import { db } from "@/server/infra/db";
import { storage } from "@/server/infra/storage";

/**
 * Daily retention (architecture.md §9.5, research-compliance.md §1). Only data that is
 * safe to purge automatically is deleted here; clinical records are never auto-deleted
 * (they go to a "due for review" list for the doctor).
 */
export async function runRetention(now = new Date()) {
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
  // Abandoned holds with no patient: 7 days.
  const holds = await db.appointment.deleteMany({
    where: { status: { in: ["EXPIRED"] }, patientId: null, createdAt: { lt: days(7) } },
  });
  // Orphan uploads never attached to a submitted booking: 24 h.
  const orphans = await db.patientUpload.findMany({
    where: { patientId: null, deletedAt: null, createdAt: { lt: days(1) } },
    take: 200,
  });
  for (const u of orphans) {
    await storage()
      .deletePrivate(u.storageKey)
      .catch(() => undefined);
    await db.patientUpload.update({ where: { id: u.id }, data: { deletedAt: now } });
  }
  // Abandoned online bookings (hold or checkout lapsed, never confirmed): purge encrypted health
  // answers and uploaded documents after 30 days.
  const abandoned = await db.appointment.findMany({
    where: {
      status: "EXPIRED",
      updatedAt: { lt: days(30) },
      OR: [{ responses: { some: {} } }, { uploads: { some: { deletedAt: null } } }],
    },
    select: { id: true },
    take: 500,
  });
  const ids = abandoned.map((a) => a.id);
  let abandonedUploads = 0;
  if (ids.length) {
    const ups = await db.patientUpload.findMany({ where: { appointmentId: { in: ids }, deletedAt: null } });
    for (const u of ups)
      await storage()
        .deletePrivate(u.storageKey)
        .catch(() => undefined);
    abandonedUploads = (
      await db.patientUpload.updateMany({
        where: { id: { in: ups.map((u) => u.id) } },
        data: { deletedAt: now },
      })
    ).count;
    await db.questionnaireResponse.deleteMany({ where: { appointmentId: { in: ids } } });
  }
  // Message logs: 12 months. Enquiries: 2 years. Cookie consent log: 2 years.
  const messages = await db.messageLog.deleteMany({ where: { createdAt: { lt: days(365) } } });
  const enquiries = await db.enquiry.findMany({
    where: { createdAt: { lt: days(730) } },
    select: { id: true },
  });
  if (enquiries.length) {
    await db.consentRecord.deleteMany({ where: { enquiryId: { in: enquiries.map((e) => e.id) } } });
    await db.enquiry.deleteMany({ where: { id: { in: enquiries.map((e) => e.id) } } });
  }
  const cookies = await db.cookieConsent.deleteMany({ where: { createdAt: { lt: days(730) } } });
  const jobs = await db.job.deleteMany({
    where: { status: { in: ["SUCCEEDED", "CANCELLED"] }, createdAt: { lt: days(30) } },
  });
  return {
    holds: holds.count,
    abandonedBookings: ids.length,
    abandonedUploads,
    orphanUploads: orphans.length,
    messages: messages.count,
    enquiries: enquiries.length,
    cookieConsents: cookies.count,
    jobs: jobs.count,
  };
}

/** Patients whose clinical records are past the default retention period (for review, never auto-deleted). */
export async function retentionReviewList(now = new Date()) {
  const eightYears = new Date(now.getTime() - 8 * 365.25 * 86_400_000);
  return db.patient.findMany({
    where: { anonymisedAt: null, lastClinicalContactAt: { lt: eightYears } },
    select: { id: true, firstName: true, lastName: true, dateOfBirth: true, lastClinicalContactAt: true },
    take: 200,
  });
}
