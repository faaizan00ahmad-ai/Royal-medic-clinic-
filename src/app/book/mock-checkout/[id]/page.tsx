import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { after } from "next/server";
import {
  confirmMockPayment,
  manageLinkFor,
  mockCheckoutView,
  returnFromCancelledCheckout,
} from "@/server/domain/payments";
import { kickJobs } from "@/server/domain/jobs";
import { formatEuro } from "@/lib/format";
import { fmtWhen } from "@/lib/time";

export const dynamic = "force-dynamic";
export const metadata = { title: "Test payment", robots: { index: false } };

/** Dev/E2E stand-in for Stripe Checkout when no Stripe keys are configured. */
export default async function MockCheckout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const view = await mockCheckoutView(id, (await cookies()).get("rm_hold")?.value);
  if (!view) notFound();

  async function pay() {
    "use server";
    const r = await confirmMockPayment(id, (await cookies()).get("rm_hold")?.value);
    after(kickJobs);
    (await cookies()).delete("rm_hold");
    // Relative redirect: /book pages send no Referer, and absolute redirects from actions need one.
    redirect(`${new URL(await manageLinkFor(r.appointmentId)).pathname}?booked=1`);
  }
  async function cancel() {
    "use server";
    const kept = await returnFromCancelledCheckout(id, (await cookies()).get("rm_hold")?.value);
    redirect(kept ? "/book?payment=cancelled" : "/book");
  }

  return (
    <div className="wrap" style={{ maxWidth: 480 }}>
      <div className="card ok-box">
        <p className="testbar">TEST MODE: no real payment</p>
        <h1 style={{ fontSize: "1.6rem" }}>Secure payment</h1>
        <p className="mut">
          GP appointment {view.reference} · {fmtWhen(view.startsAt)}
        </p>
        <p className="price" style={{ fontSize: "2rem" }}>
          {formatEuro(view.amountCents)}
        </p>
        {view.status === "PENDING" ? (
          <div className="row" style={{ justifyContent: "center" }}>
            <form action={pay}>
              <button className="btn" type="submit">
                Pay (test)
              </button>
            </form>
            <form action={cancel}>
              <button className="btn ghost" type="submit">
                Cancel
              </button>
            </form>
          </div>
        ) : (
          <p className="mut">This payment is {view.status.toLowerCase()}.</p>
        )}
      </div>
    </div>
  );
}
