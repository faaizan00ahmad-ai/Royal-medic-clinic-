import "server-only";
import { db } from "@/server/infra/db";
import { env } from "@/server/infra/env";
import { getSetting } from "@/server/infra/settings";
import { addDays, localToUtc, todayLocal } from "@/lib/time";
import { type Actor } from "../audit";
import { assertCan, doctorScope } from "../staff/permissions";

/** Dashboard figures (prototype aDash): upcoming, to collect, paid this month, online share, 7-day chart. */
export async function dashboard(actor: Actor) {
  const user = assertCan(actor, "dashboard.view");
  const scope = doctorScope(user);
  const today = todayLocal(new Date());
  const t0 = localToUtc(today, 0)!;
  const t7 = localToUtc(addDays(today, 7), 0)!;
  const monthStart = localToUtc(`${today.slice(0, 8)}01`, 0)!;
  const live = {
    in: ["PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN", "COMPLETED", "NO_SHOW"] as (
      "PENDING_PAYMENT" | "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "NO_SHOW"
    )[],
  };

  const [week, upcoming, collect, paid, online, warnings] = await Promise.all([
    db.appointment.findMany({
      where: { ...scope, startsAt: { gte: t0, lt: t7 }, status: live },
      orderBy: { startsAt: "asc" },
      include: {
        patient: { select: { firstName: true, lastName: true, preferredName: true } },
        responses: { select: { flagSeverity: true } },
      },
    }),
    db.appointment.count({
      where: { ...scope, startsAt: { gte: new Date() }, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } },
    }),
    db.appointment.findMany({
      where: {
        ...scope,
        status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] },
        paymentStatus: "UNPAID",
        priceCents: { gt: 0 },
        startsAt: { gte: new Date(Date.now() - 7 * 86_400_000) },
      },
      orderBy: { startsAt: "asc" },
      take: 8,
      include: { patient: { select: { firstName: true, lastName: true } } },
    }),
    db.payment.aggregate({
      where: {
        status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] },
        paidAt: { gte: monthStart },
        ...(scope.doctorId ? { appointment: { doctorId: scope.doctorId } } : {}),
      },
      _sum: { amountCents: true, refundedCents: true },
    }),
    db.appointment.count({
      where: { ...scope, source: "ONLINE", createdAt: { gte: monthStart }, status: live },
    }),
    setupWarnings(),
  ]);
  return {
    week,
    upcoming,
    collect,
    paidCents: (paid._sum.amountCents ?? 0) - (paid._sum.refundedCents ?? 0),
    onlineThisMonth: online,
    warnings,
    today,
  };
}

/** Launch blockers surfaced on the dashboard for owners/admins. */
export async function setupWarnings(): Promise<string[]> {
  const out: string[] = [];
  const doctors = await db.doctor.findMany({
    where: { showOnSite: true },
    select: { name: true, title: true, imcNumber: true, photoUrl: true, bio: true },
  });
  // The homepage names specialist areas (cardiology, orthopaedics…): each needs a real arrangement.
  if (!doctors.some((d) => /consultant|specialist/i.test(d.title)))
    out.push(
      "The homepage names specialist areas and consultants: add each consultant (name, specialty, Medical Council Specialist Division number) on the Doctors page, or change the homepage wording, before launch.",
    );
  for (const d of doctors) {
    if (!d.imcNumber)
      out.push(
        `Add the Medical Council registration number for ${d.name} (Doctors page). It must be shown on the website.`,
      );
    if (!d.photoUrl) out.push(`Add a photo of ${d.name} (Doctors page).`);
    if (!d.bio.trim()) out.push(`Add a short biography for ${d.name} (Doctors page).`);
  }
  // What the clinic still needs to provide (persona 4 / launch checklist).
  const unpriced = await db.service.findMany({
    where: { active: true, bookableOnline: true, priceCents: null },
    select: { name: true },
  });
  if (unpriced.length)
    out.push(`Set a price for: ${unpriced.map((x) => x.name).join(", ")} (Services page).`);
  const legal = await db.contentBlock.findMany({
    where: { key: { in: ["legal.privacy", "legal.terms", "legal.cookies", "legal.cancellation"] } },
    select: { key: true, value: true },
  });
  const stored = new Map(legal.map((b) => [b.key, JSON.stringify(b.value)]));
  const draftLegal = ["legal.privacy", "legal.terms", "legal.cookies", "legal.cancellation"].filter((k) =>
    (stored.get(k) ?? "Draft for the clinic").includes("Draft for the clinic"),
  );
  if (draftLegal.length)
    out.push(
      `Legal pages still marked as drafts for solicitor review: ${draftLegal.map((k) => k.replace("legal.", "")).join(", ")} (Content page).`,
    );
  const e = env();
  if (!e.STRIPE_SECRET_KEY) out.push("Online payments are simulated: add the Stripe keys.");
  if (!e.RESEND_API_KEY && !e.SMTP_HOST) out.push("Emails are not sent: add Resend or SMTP settings.");
  if (!e.GOOGLE_MAPS_EMBED_KEY)
    out.push("No Google Maps key: the site shows a location card with directions instead.");
  const reviews = await getSetting("reviews");
  if (!e.GOOGLE_PLACES_API_KEY || !(reviews.placeId || e.GOOGLE_PLACE_ID))
    out.push("Google reviews are not connected: add the Places API key and the clinic's Place ID.");
  const nextYear = Number(todayLocal(new Date()).slice(0, 4)) + 1;
  const holidays = await db.timeOff.count({
    where: {
      doctorId: null,
      startDate: {
        gte: new Date(`${nextYear}-01-01T00:00:00Z`),
        lte: new Date(`${nextYear}-12-31T00:00:00Z`),
      },
    },
  });
  if (!holidays) out.push(`Add the ${nextYear} bank holidays (Closed days page).`);
  const unapproved = await db.questionnaireVersion.count({
    where: { status: "PUBLISHED", clinicalApprovedAt: null },
  });
  if (unapproved)
    out.push(
      `${unapproved} questionnaire(s) use draft wording that a doctor has not approved yet (Questionnaires page).`,
    );
  const dead = await db.job.count({ where: { status: "DEAD" } });
  if (dead) out.push(`${dead} background job(s) failed permanently (Jobs page).`);
  return out;
}
