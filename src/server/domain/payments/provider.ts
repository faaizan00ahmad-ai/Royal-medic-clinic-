import "server-only";
import Stripe from "stripe";
import { env } from "@/server/infra/env";

/** Payment provider seam (architecture.md §6.2). Stripe when keyed, mock otherwise. */
export interface CheckoutInput {
  paymentId: string;
  appointmentId: string;
  reference: string;
  amountCents: number;
  customerEmail: string;
  expiresAt: Date;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
}
export interface CheckoutSession {
  id: string;
  url: string;
  expiresAt: Date;
}
export interface CheckoutStatus {
  status: "open" | "complete" | "expired";
  paid: boolean;
  paymentIntentId?: string;
  chargeId?: string;
  method?: string;
  receiptUrl?: string;
}
export interface PaymentProviderApi {
  name: "STRIPE" | "MOCK";
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;
  retrieveCheckout(id: string): Promise<CheckoutStatus>;
  refund(input: {
    paymentIntentId: string;
    amountCents: number;
    reason: string;
    idempotencyKey: string;
  }): Promise<{ id: string; status: "PENDING" | "SUCCEEDED" | "FAILED" }>;
}

let stripeClient: Stripe | undefined;
export function stripe(): Stripe {
  const key = env().STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not configured");
  stripeClient ??= new Stripe(key, { appInfo: { name: "Royal Medics booking" } });
  return stripeClient;
}

const stripeProvider: PaymentProviderApi = {
  name: "STRIPE",
  async createCheckout(i) {
    const s = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        currency: "eur",
        customer_email: i.customerEmail,
        locale: "en",
        // Generic line item: never the service name (could reveal health information).
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "eur",
              unit_amount: i.amountCents,
              product_data: { name: `GP appointment – ${i.reference}` },
            },
          },
        ],
        metadata: { appointmentId: i.appointmentId, paymentId: i.paymentId, reference: i.reference },
        payment_intent_data: {
          metadata: { appointmentId: i.appointmentId, paymentId: i.paymentId, reference: i.reference },
          description: `Royal Medics ${i.reference}`,
        },
        expires_at: Math.floor(i.expiresAt.getTime() / 1000),
        success_url: i.successUrl,
        cancel_url: i.cancelUrl,
      },
      { idempotencyKey: i.idempotencyKey },
    );
    if (!s.url) throw new Error("Stripe returned no checkout URL");
    return { id: s.id, url: s.url, expiresAt: new Date(s.expires_at * 1000) };
  },
  async retrieveCheckout(id) {
    const s = await stripe().checkout.sessions.retrieve(id, { expand: ["payment_intent.latest_charge"] });
    const pi = typeof s.payment_intent === "object" ? s.payment_intent : null;
    const charge = pi && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
    const details = charge?.payment_method_details;
    const method = details?.card?.wallet?.type ?? details?.type ?? undefined;
    return {
      status: (s.status ?? "open") as CheckoutStatus["status"],
      paid: s.payment_status === "paid",
      paymentIntentId: pi?.id ?? (typeof s.payment_intent === "string" ? s.payment_intent : undefined),
      chargeId: charge?.id,
      method,
      receiptUrl: charge?.receipt_url ?? undefined,
    };
  },
  async refund(i) {
    const r = await stripe().refunds.create(
      {
        payment_intent: i.paymentIntentId,
        amount: i.amountCents,
        reason: "requested_by_customer",
        metadata: { reason: i.reason.slice(0, 200) },
      },
      { idempotencyKey: i.idempotencyKey },
    );
    return {
      id: r.id,
      status: r.status === "succeeded" ? "SUCCEEDED" : r.status === "failed" ? "FAILED" : "PENDING",
    };
  },
};

/** Mock provider: local dev and E2E without keys. The mock checkout page confirms payment. */
const mockProvider: PaymentProviderApi = {
  name: "MOCK",
  async createCheckout(i) {
    return { id: `mock_${i.paymentId}`, url: `/book/mock-checkout/${i.paymentId}`, expiresAt: i.expiresAt };
  },
  async retrieveCheckout() {
    // The mock checkout page calls confirmPaid directly; status lookups report "open".
    return { status: "open", paid: false };
  },
  async refund(i) {
    return { id: `mock_re_${i.idempotencyKey}`, status: "SUCCEEDED" };
  },
};

export function paymentProvider(): PaymentProviderApi {
  return env().STRIPE_SECRET_KEY ? stripeProvider : mockProvider;
}
