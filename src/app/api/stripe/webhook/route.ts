import { NextResponse } from "next/server";
import { after } from "next/server";
import { constructStripeEvent, handleStripeEvent } from "@/server/domain/payments";
import { kickJobs } from "@/server/domain/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stripe webhook: raw body + signature verification, idempotent per event id. */
export async function POST(req: Request) {
  const sig = req.headers.get("stripe-signature");
  if (!sig) return NextResponse.json({ error: "missing signature" }, { status: 400 });
  const body = await req.text();
  let event;
  try {
    event = constructStripeEvent(body, sig);
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  try {
    const result = await handleStripeEvent(event);
    after(kickJobs);
    return NextResponse.json({ received: true, result });
  } catch {
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
