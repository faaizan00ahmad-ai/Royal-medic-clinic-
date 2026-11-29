import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { after } from "next/server";
import { confirmBySession, manageLinkFor, returnFromCancelledCheckout } from "@/server/domain/payments";
import { kickJobs } from "@/server/domain/jobs";

export const dynamic = "force-dynamic";

/** Stripe success/cancel landing: confirm immediately (don't wait for the webhook), then redirect. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const base = process.env.APP_URL ?? url.origin;
  const jar = await cookies();
  const sessionId = url.searchParams.get("session_id");
  if (sessionId && /^[A-Za-z0-9_]{8,200}$/.test(sessionId)) {
    const r = await confirmBySession(sessionId).catch(() => null);
    if (r && r.outcome !== "unpaid") {
      after(kickJobs);
      jar.delete("rm_hold");
      return NextResponse.redirect(`${await manageLinkFor(r.appointmentId)}?booked=1`, 303);
    }
    return NextResponse.redirect(`${base}/book?payment=pending`, 303);
  }
  const paymentId = url.searchParams.get("p");
  if (url.searchParams.get("cancelled") && paymentId && /^[a-z0-9]{10,40}$/.test(paymentId)) {
    const kept = await returnFromCancelledCheckout(paymentId, jar.get("rm_hold")?.value);
    return NextResponse.redirect(`${base}/book${kept ? "?payment=cancelled" : ""}`, 303);
  }
  return NextResponse.redirect(`${base}/book`, 303);
}
