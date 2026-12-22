import "server-only";
/**
 * Payments (architecture.md §6): checkout creation, idempotent confirmation (webhook
 * and return page race safely), refunds via jobs, clinic payments and receipts.
 */
import type Stripe from "stripe";
import { db, Prisma, type Tx } from "@/server/infra/db";
import { enqueue } from "@/server/infra/jobs";
import { getSetting } from "@/server/infra/settings";
import { log } from "@/server/infra/logger";
import { env, isProductionDeployment } from "@/server/infra/env";
import { isDemo } from "@/server/infra/demo";
import { DomainError } from "../errors";
import { audit, SYSTEM, type Actor } from "../audit";
import { assertCan, doctorScope } from "../staff/permissions";
import { enqueueConfirmation, enqueueAppointmentEmail, appUrl, manageUrl } from "../notifications";
import { sha256Hex } from "@/server/infra/crypto";
import { assertNoOverlap, slotKey, withDoctorLock } from "../booking/holds";
import { paymentProvider, stripe } from "./provider";

export { paymentProvider } from "./provider";
export const paymentsAreMocked = () => !env().STRIPE_SECRET_KEY;
/**
 * Online card payment is offered when Stripe is keyed, in the client demo (simulated), and in local
 * development or tests (mock checkout). A live deployment without Stripe takes payment at the clinic
 * only: the mock checkout must never stand in for real payments there.
 */
export const onlinePaymentsEnabled = () => !!env().STRIPE_SECRET_KEY || isDemo() || !isProductionDeployment();

/** Sequential insurer-ready receipt number, e.g. RM-2026-000123 (same transaction). */
export async function issueReceipt(
  tx: Tx,
  appointmentId: string,
  paymentId: string | null,
  method: string,
): Promise<string> {
  const a = await tx.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    include: { patient: true, doctor: true, service: true },
  });
  const year = new Date().getUTCFullYear();
  const counter = await tx.receiptCounter.upsert({
    where: { year },
    create: { year, last: 1 },
    update: { last: { increment: 1 } },
  });
  const number = `RM-${year}-${String(counter.last).padStart(6, "0")}`;
  const amount = a.priceCents - a.discountCents;
  const vatCents = Math.round((amount * a.service.vatRateBps) / (10_000 + a.service.vatRateBps));
  await tx.receipt.create({
    data: {
      number,
      appointmentId,
      paymentId,
      patientId: a.patientId,
      patientName: a.patient ? `${a.patient.firstName} ${a.patient.lastName}` : "",
      doctorName: a.doctor.name,
      doctorImc: a.doctor.imcNumber,
      lineItems: [
        { description: a.serviceName, amountCents: amount, vatRateBps: a.service.vatRateBps, vatCents },
      ],
      totalCents: amount,
      method,
    },
  });
  return number;
}

/** Start online payment for a PENDING_PAYMENT appointment (called after the booking commit). */
export async function startCheckout(appointmentId: string): Promise<string> {
  const a = await db.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    include: { patient: true, bookedByContact: true, payments: true },
  });
  const payment = a.payments.find((p) => p.status === "PENDING");
  if (!payment || a.status !== "PENDING_PAYMENT") throw new DomainError("CONFLICT");
  const booking = await getSetting("booking");
  const provider = paymentProvider();
  const expiresAt = new Date(Date.now() + 30 * 60_000 + 30_000); // Stripe minimum is 30 minutes
  const attempt = a.payments.length;
  const session = await provider.createCheckout({
    paymentId: payment.id,
    appointmentId: a.id,
    reference: a.reference,
    amountCents: payment.amountCents,
    customerEmail: a.bookedByContact?.email ?? a.patient?.email ?? "",
    expiresAt,
    successUrl: appUrl("/book/return?session_id={CHECKOUT_SESSION_ID}"),
    cancelUrl: appUrl(`/book/return?cancelled=1&p=${payment.id}`),
    idempotencyKey: `checkout:${a.id}:${attempt}`,
  });
  await db.$transaction([
    db.payment.update({
      where: { id: payment.id },
      data: { stripeCheckoutSessionId: session.id, checkoutExpiresAt: session.expiresAt },
    }),
    db.appointment.update({
      where: { id: a.id },
      data: {
        holdExpiresAt: new Date(
          Math.max(
            session.expiresAt.getTime() + 5 * 60_000,
            Date.now() + booking.checkoutHoldMinutes * 60_000,
          ),
        ),
      },
    }),
  ]);
  return session.url;
}

interface PaidInfo {
  method?: string;
  paymentIntentId?: string;
  chargeId?: string;
  receiptUrl?: string;
}

/**
 * Idempotent confirmation. The first caller flips PENDING_PAYMENT -> CONFIRMED and
 * enqueues emails; later callers are no-ops. Late payments for lapsed holds re-acquire
 * the slot if still free, otherwise refund automatically.
 */
export async function confirmPaid(
  paymentId: string,
  info: PaidInfo,
): Promise<{ appointmentId: string; outcome: "confirmed" | "already" | "late_refund" }> {
  return db.$transaction(async (tx) => {
    // Lock the payment first: the Stripe webhook and the patient's return page can confirm the
    // same payment at the same moment. Without the lock both read PENDING, and the second took
    // the "hold lapsed" path below with a stale appointment status (second receipt and email).
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { appointment: true },
    });
    const a = payment.appointment;
    const paidData = {
      status: "SUCCEEDED" as const,
      paidAt: new Date(),
      method: info.method ?? (payment.provider === "MOCK" ? "mock" : "card"),
      stripePaymentIntentId: info.paymentIntentId ?? payment.stripePaymentIntentId,
      stripeChargeId: info.chargeId ?? payment.stripeChargeId,
      receiptUrl: info.receiptUrl ?? payment.receiptUrl,
    };
    if (payment.status === "SUCCEEDED") return { appointmentId: a.id, outcome: "already" as const };

    const flipped = await tx.appointment.updateMany({
      where: { id: a.id, status: "PENDING_PAYMENT" },
      data: {
        status: "CONFIRMED",
        paymentStatus: "PAID",
        confirmedAt: new Date(),
        holdTokenHash: null,
        holdExpiresAt: null,
      },
    });
    if (flipped.count === 1) {
      await tx.payment.update({ where: { id: payment.id }, data: paidData });
      await issueReceipt(tx, a.id, payment.id, paidData.method);
      await tx.patient.updateMany({
        where: { id: a.patientId ?? "" },
        data: { lastClinicalContactAt: new Date() },
      });
      await enqueueConfirmation(tx, a);
      await audit(tx, SYSTEM, "payment.succeeded", {
        entityType: "Appointment",
        entityId: a.id,
        summary: `Online payment received for ${a.reference}`,
      });
      return { appointmentId: a.id, outcome: "confirmed" as const };
    }
    if (a.status === "CONFIRMED" || a.status === "CHECKED_IN" || a.status === "COMPLETED")
      return { appointmentId: a.id, outcome: "already" as const };

    // Edge: hold lapsed (EXPIRED/CANCELLED) but money arrived. Try to re-acquire the slot.
    await tx.payment.update({ where: { id: payment.id }, data: paidData });
    await withDoctorLock(tx, a.doctorId);
    try {
      await assertNoOverlap(tx, a.doctorId, a.startsAt, a.blockedUntil, a.id);
      await tx.appointment.update({
        where: { id: a.id },
        data: {
          status: "CONFIRMED",
          paymentStatus: "PAID",
          activeSlotKey: slotKey(a.doctorId, a.startsAt),
          confirmedAt: new Date(),
          holdTokenHash: null,
          holdExpiresAt: null,
          cancelledAt: null,
          cancelledBy: null,
        },
      });
      await issueReceipt(tx, a.id, payment.id, paidData.method);
      await enqueueConfirmation(tx, a);
      await audit(tx, SYSTEM, "payment.late_confirmed", {
        entityType: "Appointment",
        entityId: a.id,
        summary: `Late payment confirmed ${a.reference}`,
      });
      return { appointmentId: a.id, outcome: "confirmed" as const };
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
      await requestRefund(
        tx,
        payment.id,
        payment.amountCents,
        "Slot no longer available when payment arrived",
        null,
      );
      await audit(tx, SYSTEM, "payment.late_refund", {
        entityType: "Appointment",
        entityId: a.id,
        summary: `Payment arrived after hold expired; refunded ${a.reference}`,
      });
      return { appointmentId: a.id, outcome: "late_refund" as const };
    }
  });
}

/** Return-page confirmation: look up the session with the provider and confirm if paid. */
export async function confirmBySession(sessionId: string) {
  const payment = await db.payment.findUnique({ where: { stripeCheckoutSessionId: sessionId } });
  if (!payment) return null;
  if (payment.status === "SUCCEEDED")
    return { appointmentId: payment.appointmentId, outcome: "already" as const };
  const st = await paymentProvider().retrieveCheckout(sessionId);
  if (!st.paid) return { appointmentId: payment.appointmentId, outcome: "unpaid" as const };
  return confirmPaid(payment.id, st);
}

/** Mock checkout page: confirm (test mode only). */
export async function confirmMockPayment(paymentId: string, holdToken: string | undefined) {
  if (!paymentsAreMocked() || !onlinePaymentsEnabled()) throw new DomainError("FORBIDDEN");
  const p = await db.payment.findUnique({
    where: { id: paymentId },
    include: { appointment: { select: { holdTokenHash: true } } },
  });
  if (!p || p.provider !== "MOCK") throw new DomainError("NOT_FOUND");
  // V-3: like the real flow, only the browser that made the booking can complete its payment.
  if (!holdToken || p.appointment.holdTokenHash !== sha256Hex(holdToken)) throw new DomainError("FORBIDDEN");
  return confirmPaid(paymentId, { method: "mock" });
}

/** Checkout abandoned/expired: release the slot if still awaiting payment. */
export async function expireCheckout(paymentId: string, reason: "expired" | "cancelled" | "failed") {
  await db.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId } });
    if (!p || p.status !== "PENDING") return;
    await tx.payment.update({
      where: { id: p.id },
      data: { status: reason === "failed" ? "FAILED" : "CANCELLED" },
    });
    await tx.appointment.updateMany({
      where: { id: p.appointmentId, status: "PENDING_PAYMENT" },
      data: { status: "EXPIRED", activeSlotKey: null, holdTokenHash: null, paymentStatus: "UNPAID" },
    });
  });
}

/** Patient chose "back" on Stripe: keep the hold, return the booking to HELD for another try. */
export async function cancelCheckoutKeepHold(paymentId: string, holdTokenHash: string) {
  await db.$transaction(async (tx) => {
    const p = await tx.payment.findUnique({ where: { id: paymentId }, include: { appointment: true } });
    if (!p || p.status !== "PENDING" || p.appointment.status !== "PENDING_PAYMENT") return;
    await tx.payment.update({ where: { id: p.id }, data: { status: "CANCELLED" } });
    await tx.appointment.update({
      where: { id: p.appointmentId },
      data: { status: "HELD", holdTokenHash, paymentStatus: "UNPAID" },
    });
  });
  if (!paymentsAreMocked()) {
    const p = await db.payment.findUnique({ where: { id: paymentId } });
    if (p?.stripeCheckoutSessionId)
      await stripe()
        .checkout.sessions.expire(p.stripeCheckoutSessionId)
        .catch(() => undefined);
  }
}

// ───────────────────────── Refunds ─────────────────────────

export async function requestRefund(
  tx: Tx,
  paymentId: string,
  amountCents: number,
  reason: string,
  userId: string | null,
) {
  const p = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
  const pendingRefunds = await tx.refund.aggregate({
    where: { paymentId, status: "PENDING" },
    _sum: { amountCents: true },
  });
  const remaining = p.amountCents - p.refundedCents - (pendingRefunds._sum.amountCents ?? 0);
  if (p.status !== "SUCCEEDED" && p.status !== "PARTIALLY_REFUNDED")
    throw new DomainError("CONFLICT", "Payment not refundable");
  if (amountCents <= 0 || amountCents > remaining)
    throw new DomainError("VALIDATION", "Refund amount exceeds the remaining balance");
  if (p.provider === "CLINIC") {
    // Cash/terminal payments are refunded at the desk; record it directly.
    await tx.refund.create({
      data: { paymentId, amountCents, reason, createdByUserId: userId, status: "SUCCEEDED" },
    });
    await applyRefunded(tx, paymentId, amountCents);
    return;
  }
  const r = await tx.refund.create({ data: { paymentId, amountCents, reason, createdByUserId: userId } });
  await enqueue(tx, {
    type: "payment.refund",
    payload: { refundId: r.id },
    idempotencyKey: `refund:${r.id}`,
  });
}

async function applyRefunded(tx: Tx, paymentId: string, amountCents: number) {
  const p = await tx.payment.update({
    where: { id: paymentId },
    data: { refundedCents: { increment: amountCents } },
  });
  const full = p.refundedCents >= p.amountCents;
  await tx.payment.update({
    where: { id: paymentId },
    data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" },
  });
  await tx.appointment.update({
    where: { id: p.appointmentId },
    data: { paymentStatus: full ? "REFUNDED" : "PARTIALLY_REFUNDED" },
  });
}

export async function handleRefundJob(payload: Record<string, unknown>) {
  const refundId = String(payload.refundId);
  const r = await db.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!r || r.status !== "PENDING") return;
  if (r.payment.provider === "STRIPE" && !r.payment.stripePaymentIntentId)
    throw new Error("Payment has no PaymentIntent yet");
  const res = await paymentProvider().refund({
    paymentIntentId: r.payment.stripePaymentIntentId ?? "mock",
    amountCents: r.amountCents,
    reason: r.reason,
    idempotencyKey: `refund:${r.id}`,
  });
  await db.$transaction(async (tx) => {
    await tx.refund.update({ where: { id: r.id }, data: { stripeRefundId: res.id, status: res.status } });
    if (res.status === "SUCCEEDED") await applyRefunded(tx, r.paymentId, r.amountCents);
  });
  if (res.status === "FAILED") throw new Error("Refund failed at provider");
}

// ───────────────────────── Reconciliation ─────────────────────────

export async function reconcileStaleCheckouts(): Promise<number> {
  const stale = await db.payment.findMany({
    where: { status: "PENDING", checkoutExpiresAt: { lt: new Date(Date.now() - 5 * 60_000) } },
    select: { id: true },
    take: 50,
  });
  await enqueue(
    db,
    stale.map((p) => ({
      type: "payment.reconcile",
      payload: { paymentId: p.id },
      idempotencyKey: `reconcile:${p.id}`,
    })),
  );
  return stale.length;
}

export async function handleReconcileJob(payload: Record<string, unknown>) {
  const p = await db.payment.findUnique({ where: { id: String(payload.paymentId) } });
  if (!p || p.status !== "PENDING") return;
  if (p.provider === "STRIPE" && p.stripeCheckoutSessionId) {
    const st = await paymentProvider().retrieveCheckout(p.stripeCheckoutSessionId);
    if (st.paid) {
      await confirmPaid(p.id, st);
      return;
    }
  }
  await expireCheckout(p.id, "expired");
}

// ───────────────────────── Stripe webhook ─────────────────────────

export function constructStripeEvent(body: string, signature: string): Stripe.Event {
  const secret = env().STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new DomainError("FORBIDDEN");
  return stripe().webhooks.constructEvent(body, signature, secret);
}

/** Process a verified event once (StripeEvent insert is the idempotency guard). */
export async function handleStripeEvent(event: Stripe.Event): Promise<"processed" | "duplicate" | "ignored"> {
  try {
    await db.stripeEvent.create({ data: { id: event.id, type: event.type } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return "duplicate";
    throw e;
  }
  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const s = event.data.object;
        if (s.payment_status !== "paid") return "ignored";
        const p = await db.payment.findUnique({ where: { stripeCheckoutSessionId: s.id } });
        if (!p) return "ignored";
        const st = await paymentProvider().retrieveCheckout(s.id);
        await confirmPaid(p.id, st);
        return "processed";
      }
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const p = await db.payment.findUnique({ where: { stripeCheckoutSessionId: event.data.object.id } });
        if (p) await expireCheckout(p.id, event.type === "checkout.session.expired" ? "expired" : "failed");
        return "processed";
      }
      case "charge.refunded": {
        const ch = event.data.object;
        const pi = typeof ch.payment_intent === "string" ? ch.payment_intent : ch.payment_intent?.id;
        if (!pi) return "ignored";
        await db.$transaction(async (tx) => {
          const p = await tx.payment.findUnique({ where: { stripePaymentIntentId: pi } });
          if (!p) return;
          await tx.refund.updateMany({
            where: { paymentId: p.id, status: "PENDING" },
            data: { status: "SUCCEEDED" },
          });
          const refunded = ch.amount_refunded;
          if (refunded > p.refundedCents) await applyRefunded(tx, p.id, refunded - p.refundedCents);
        });
        return "processed";
      }
      case "charge.dispute.created": {
        const d = event.data.object;
        const pi = typeof d.payment_intent === "string" ? d.payment_intent : d.payment_intent?.id;
        const p = pi
          ? await db.payment.findUnique({
              where: { stripePaymentIntentId: pi },
              include: { appointment: true },
            })
          : null;
        if (p)
          await db.$transaction(async (tx) => {
            await audit(tx, SYSTEM, "payment.dispute", {
              entityType: "Appointment",
              entityId: p.appointmentId,
              summary: `Card dispute opened for ${p.appointment.reference}`,
            });
            await enqueueAppointmentEmail(tx, "CLINIC_NOTIFICATION", p.appointment, {
              event: "card dispute opened",
            });
          });
        return "processed";
      }
      default:
        return "ignored";
    }
  } catch (e) {
    // Allow Stripe to retry: remove the idempotency row so the event is processed again.
    await db.stripeEvent.delete({ where: { id: event.id } }).catch(() => undefined);
    log.error("stripe.webhook_failed", { type: event.type, err: e });
    throw e;
  }
}

// ───────────────────────── Clinic (reception) payments ─────────────────────────

export async function markPaidAtClinic(actor: Actor, appointmentId: string, method: "cash" | "terminal") {
  const user = assertCan(actor, "payments.markPaid");
  return db.$transaction(async (tx) => {
    const a = await tx.appointment.findFirst({ where: { id: appointmentId, ...doctorScope(user) } });
    if (!a) throw new DomainError("NOT_FOUND");
    if (a.paymentStatus === "PAID" || a.priceCents <= 0)
      throw new DomainError("CONFLICT", "Nothing to collect");
    const p = await tx.payment.create({
      data: {
        appointmentId,
        provider: "CLINIC",
        status: "SUCCEEDED",
        amountCents: a.priceCents - a.discountCents,
        method,
        recordedByUserId: user.id,
        paidAt: new Date(),
      },
    });
    await tx.appointment.update({
      where: { id: appointmentId },
      data: { paymentStatus: "PAID", paymentChoice: "CLINIC" },
    });
    const number = await issueReceipt(tx, appointmentId, p.id, method);
    await audit(tx, actor, "payment.clinic", {
      entityType: "Appointment",
      entityId: appointmentId,
      summary: `Marked paid at clinic (${method}) ${a.reference}, receipt ${number}`,
    });
    return number;
  });
}

export async function staffRefund(actor: Actor, appointmentId: string, amountCents: number, reason: string) {
  const user = assertCan(actor, "payments.refund");
  if (!reason.trim()) throw new DomainError("VALIDATION", "A reason is required");
  await db.$transaction(async (tx) => {
    const p = await tx.payment.findFirst({
      where: { appointmentId, status: { in: ["SUCCEEDED", "PARTIALLY_REFUNDED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!p) throw new DomainError("NOT_FOUND", "No payment to refund");
    await requestRefund(tx, p.id, amountCents, reason, user.id);
    await audit(tx, actor, "payment.refund", {
      entityType: "Appointment",
      entityId: appointmentId,
      summary: `Refund of €${(amountCents / 100).toFixed(2)} requested`,
      meta: { reason: reason.slice(0, 200) },
    });
  });
}

/** Stripe "back" link: if this browser owns the booking, put it back to HELD so it can retry. */
export async function returnFromCancelledCheckout(
  paymentId: string,
  holdToken: string | undefined,
): Promise<boolean> {
  if (!holdToken) return false;
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { appointment: true } });
  const hash = sha256Hex(holdToken);
  if (!p || p.appointment.holdTokenHash !== hash) return false;
  await cancelCheckoutKeepHold(paymentId, hash);
  return true;
}

export async function manageLinkFor(appointmentId: string): Promise<string> {
  const a = await db.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    select: { manageTokenVersion: true },
  });
  return manageUrl(appointmentId, a.manageTokenVersion);
}

/** Mock checkout page data (test mode only). */
export async function mockCheckoutView(paymentId: string, holdToken: string | undefined) {
  if (!paymentsAreMocked() || !onlinePaymentsEnabled()) return null;
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { appointment: true } });
  if (!p || p.provider !== "MOCK") return null;
  if (p.status === "PENDING" && (!holdToken || p.appointment.holdTokenHash !== sha256Hex(holdToken)))
    return null;
  return {
    id: p.id,
    amountCents: p.amountCents,
    status: p.status,
    reference: p.appointment.reference,
    startsAt: p.appointment.startsAt,
  };
}
