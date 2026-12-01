import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { appointmentByToken, canChangeOnline } from "@/server/domain/booking";
import { getBookingSettings } from "@/server/domain/content/booking";
import { checkRate, devEmailMode } from "@/server/domain/security";
import { MinimalShell } from "@/components/site/MinimalShell";
import { formatEuro, telHref } from "@/lib/format";
import { fmtLong, fmtTime } from "@/lib/time";
import { ManageActions } from "./ManageActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your appointment", robots: { index: false, follow: false } };

const STATUS: Record<string, [string, string]> = {
  CONFIRMED: ["Confirmed", "ok"],
  PENDING_PAYMENT: ["Awaiting payment", "warn"],
  CHECKED_IN: ["Checked in", "ok"],
  COMPLETED: ["Completed", "grey"],
  NO_SHOW: ["Missed", "bad"],
  CANCELLED: ["Cancelled", "bad"],
};

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ booked?: string }>;
}) {
  const { token } = await params;
  const { booked } = await searchParams;
  if (!(await checkRate("manageIp"))) notFound();
  const a = await appointmentByToken(token);
  if (!a) notFound();
  const { booking } = await getBookingSettings();
  const devMail = await devEmailMode();
  const tz = a.location.timezone;
  const phones = a.location.phones;
  const changeable =
    ["CONFIRMED", "PENDING_PAYMENT"].includes(a.status) &&
    canChangeOnline(a.startsAt, booking.cancelWindowHours);
  const upcoming =
    ["CONFIRMED", "PENDING_PAYMENT", "CHECKED_IN"].includes(a.status) && a.startsAt > new Date();
  const [label, tone] = STATUS[a.status] ?? [a.status, "grey"];
  const paidOnline = a.payments.some((p) => p.status === "SUCCEEDED" && p.provider !== "CLINIC");
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${a.location.addressLine2 ?? a.location.addressLine1}, ${a.location.town}, ${a.location.eircode}, Ireland`)}`;
  const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Royal Medics appointment (${a.reference})`)}&dates=${a.startsAt.toISOString().replace(/[-:]|\.\d{3}/g, "")}/${a.endsAt.toISOString().replace(/[-:]|\.\d{3}/g, "")}&location=${encodeURIComponent(`${a.location.addressLine2 ?? ""}, ${a.location.town} ${a.location.eircode}`)}`;
  const payment =
    a.paymentStatus === "PAID"
      ? `${formatEuro(a.priceCents)} paid online`
      : a.paymentStatus === "NOT_REQUIRED"
        ? "Nothing to pay online"
        : a.paymentStatus === "REFUNDED"
          ? "Refunded"
          : a.paymentStatus === "PARTIALLY_REFUNDED"
            ? "Partly refunded"
            : a.medicalCardDeclared
              ? "Medical card: the clinic will confirm the fee"
              : `${formatEuro(a.priceCents)} to pay at the clinic`;

  return (
    <MinimalShell>
      <section className="sec">
        <div className="wrap" style={{ maxWidth: 620 }}>
          {booked && a.status === "CONFIRMED" ? (
            <div className="card ok-box" style={{ marginBottom: 16 }}>
              <div className="tick" aria-hidden="true">
                ✓
              </div>
              <h1>Your appointment is booked</h1>
              <p className="mut">
                A confirmation email is on its way. Reminders are sent 24 hours and 2 hours before.
              </p>
              {devMail ? (
                <p className="testbar" style={{ borderRadius: 12 }}>
                  Development mode: no email was sent. This page is the manage link from the confirmation
                  email (bookmark it to test cancel/reschedule); the email text is in Admin → Emails.
                </p>
              ) : null}
            </div>
          ) : (
            <h1>Your appointment</h1>
          )}
          <div className="card">
            <dl className="kv">
              <dt>Status</dt>
              <dd>
                <span className={`pill ${tone}`}>{label}</span>
              </dd>
              <dt>Reference</dt>
              <dd>{a.reference}</dd>
              <dt>Service</dt>
              <dd>{a.serviceName}</dd>
              <dt>When</dt>
              <dd>
                {fmtLong(a.startsAt, tz)}, {fmtTime(a.startsAt, tz)} (Irish time)
              </dd>
              <dt>Doctor</dt>
              <dd>{a.doctor.name}</dd>
              <dt>Where</dt>
              <dd>
                {a.channel === "PHONE"
                  ? "By phone: the doctor will call your mobile"
                  : `${a.location.addressLine1}, ${a.location.addressLine2 ?? ""}, ${a.location.town} ${a.location.eircode}`}
              </dd>
              {a.channel !== "PHONE" && a.location.accessibility ? (
                <>
                  <dt>Getting here</dt>
                  <dd style={{ fontWeight: 400 }}>{a.location.accessibility}</dd>
                </>
              ) : null}
              <dt>Payment</dt>
              <dd>{payment}</dd>
              <dt>Health questions</dt>
              <dd>
                {a.responses.length ? "Completed ✓" : "Not completed (the doctor will ask at your visit)"}
              </dd>
            </dl>
            {a.service.preVisitInstructions && upcoming ? (
              <p className="note" style={{ marginTop: 14, marginBottom: 0 }}>
                <b>Before your appointment:</b> {a.service.preVisitInstructions}
              </p>
            ) : null}
            {upcoming ? (
              <div className="row" style={{ marginTop: 16 }}>
                <a className="btn ghost sm" href={`/api/ics/${token}`}>
                  Add to calendar (.ics)
                </a>
                <a className="btn ghost sm" href={gcal} target="_blank" rel="noopener noreferrer">
                  Google Calendar
                </a>
                {a.channel !== "PHONE" ? (
                  <a className="btn ghost sm" href={directions} target="_blank" rel="noopener noreferrer">
                    Directions
                  </a>
                ) : null}
              </div>
            ) : null}
            {changeable ? (
              <ManageActions token={token} serviceSlug={a.service.slug} paidOnline={paidOnline} />
            ) : upcoming ? (
              <div className="note" style={{ marginTop: 16, marginBottom: 0 }}>
                Online changes close {booking.cancelWindowHours} hours before your appointment. To change or
                cancel, please phone{" "}
                {phones.map((p, i) => (
                  <span key={p}>
                    {i ? " or " : ""}
                    <a href={telHref(p)}>{p}</a>
                  </span>
                ))}
                .
              </div>
            ) : null}
          </div>
          <p className="small mut" style={{ marginTop: 14 }}>
            What to bring: photo ID, your medical card and PPS number if you have one, a list of your
            medications and any letters or results. Running late? Call{" "}
            <a href={telHref(phones[0] ?? "")}>{phones[0]}</a>.
          </p>
          {a.status === "CANCELLED" ? (
            <p>
              <a className="btn" href="/book">
                Book again
              </a>
            </p>
          ) : null}
        </div>
      </section>
    </MinimalShell>
  );
}
