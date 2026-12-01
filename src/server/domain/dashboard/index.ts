import "server-only";
import { db } from "@/server/infra/db";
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
    select: { name: true, imcNumber: true },
  });
  for (const d of doctors)
    if (!d.imcNumber)
      out.push(
        `Add the Medical Council registration number for ${d.name} (Doctors page). It must be shown on the website.`,
      );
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
