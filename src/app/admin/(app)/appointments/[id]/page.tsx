import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "../../../_lib/auth";
import { AdminHead, PayPill, StatusBadge } from "../../../_lib/ui";
import { ActionForm, Submit } from "../../../_lib/ActionForm";
import { getAppointmentForStaff } from "@/server/domain/booking/staff";
import { can, canViewClinical } from "@/server/domain/staff/permissions";
import { getBookingSettings } from "@/server/domain/content/booking";
import { isDomainError } from "@/server/domain/errors";
import { cancelAction, noteAction, refundAction, rescheduleAction } from "../actions";
import { LinksButtons, MarkPaidButton, StatusButtons } from "./Buttons";
import { displayPhone, formatEuro } from "@/lib/format";
import { dbDateToStr, fmtDateStr, fmtTime, fmtWhen, localParts, minutesToHHMM } from "@/lib/time";

export const metadata = { title: "Appointment" };

export default async function AppointmentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, actor } = await requireStaff("appointments.view");
  const a = await getAppointmentForStaff(actor, id).catch((e: unknown) => {
    if (isDomainError(e)) notFound();
    throw e;
  });
  const { clinical } = await getBookingSettings();
  const clinicalOk =
    can(user, "clinical.view") && canViewClinical(user, a.doctorId, clinical.adminCanViewClinical);
  const p = a.patient;
  const manage = can(user, "appointments.manage");
  const active = ["CONFIRMED", "PENDING_PAYMENT", "CHECKED_IN"].includes(a.status);
  const paid = a.payments.find((x) => x.status === "SUCCEEDED" || x.status === "PARTIALLY_REFUNDED");
  const local = localParts(a.startsAt);

  return (
    <>
      <AdminHead
        title={`${p?.firstName ?? ""} ${p?.lastName ?? ""}`.trim() || a.reference}
        intro={`${a.reference} · ${a.serviceName} · ${fmtWhen(a.startsAt)} · ${a.doctor.name}`}
      >
        <Link className="btn ghost" href="/admin/appointments">
          ← Diary
        </Link>
        {clinicalOk ? (
          <Link className="btn" href={`/admin/appointments/${a.id}/clinical`}>
            Clinician view
          </Link>
        ) : null}
      </AdminHead>
      <div className="dash2">
        <div className="col">
          <div className="card kvcard">
            <div className="cardhead">
              <h2 style={{ fontSize: "1.05rem" }}>Appointment</h2>
              <span className="row" style={{ gap: 6 }}>
                <StatusBadge status={a.status} />
                <PayPill status={a.paymentStatus} priceCents={a.priceCents} />
              </span>
            </div>
            <dl className="kv">
              <dt>When</dt>
              <dd>
                {fmtDateStr(local.date, { weekday: "long", day: "numeric", month: "long" })},{" "}
                {fmtTime(a.startsAt)}–{fmtTime(a.endsAt)}
              </dd>
              <dt>Service</dt>
              <dd>
                {a.serviceName} ({a.durationMin} min, {formatEuro(a.priceCents)})
              </dd>
              <dt>Booked</dt>
              <dd>
                {a.source.toLowerCase()} · {fmtWhen(a.createdAt)}
                {a.rescheduleCount ? ` · moved ${a.rescheduleCount}×` : ""}
              </dd>
              <dt>Health questions</dt>
              <dd>
                {a.responses.length
                  ? `Completed ✓${a.uploads.length ? ` · ${a.uploads.length} document(s)` : ""}`
                  : "Not completed"}
              </dd>
              {a.medicalCardDeclared ? (
                <>
                  <dt>Cover</dt>
                  <dd>Medical card / GP visit card declared</dd>
                </>
              ) : null}
              {a.cancelledAt ? (
                <>
                  <dt>Cancelled</dt>
                  <dd>
                    {fmtWhen(a.cancelledAt)} by {a.cancelledBy?.toLowerCase()}{" "}
                    {a.cancelReason ? `(${a.cancelReason})` : ""}
                  </dd>
                </>
              ) : null}
            </dl>
            {manage ? (
              <div style={{ marginTop: 14 }}>
                <StatusButtons id={a.id} status={a.status} />
              </div>
            ) : null}
            {can(user, "payments.markPaid") &&
            a.paymentStatus === "UNPAID" &&
            a.priceCents > 0 &&
            a.status !== "CANCELLED" ? (
              <div style={{ marginTop: 10 }}>
                <MarkPaidButton id={a.id} />
              </div>
            ) : null}
          </div>
          {p && can(user, "patients.view") ? (
            <div className="card kvcard">
              <div className="cardhead">
                <h2 style={{ fontSize: "1.05rem" }}>Patient</h2>
                <Link className="small" href={`/admin/patients/${p.id}`}>
                  Patient record
                </Link>
              </div>
              <dl className="kv">
                <dt>Date of birth</dt>
                <dd>{dbDateToStr(p.dateOfBirth)}</dd>
                <dt>Mobile</dt>
                <dd>
                  <a href={`tel:${p.mobile}`}>{displayPhone(p.mobile)}</a>
                </dd>
                <dt>Email</dt>
                <dd>{p.email}</dd>
                {p.guardianName ? (
                  <>
                    <dt>Guardian</dt>
                    <dd>
                      {p.guardianName} ({p.guardianRelationship}){" "}
                      {p.guardianPhone ? displayPhone(p.guardianPhone) : ""}
                    </dd>
                  </>
                ) : null}
                {p.interpreterRequired ? (
                  <>
                    <dt>Interpreter</dt>
                    <dd>Requested ({p.preferredLanguage ?? "language not given"})</dd>
                  </>
                ) : null}
              </dl>
            </div>
          ) : null}
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Payments</h2>
            {a.payments.length ? (
              a.payments.map((x) => (
                <p className="small" key={x.id} style={{ margin: "4px 0" }}>
                  {x.provider.toLowerCase()} · {formatEuro(x.amountCents)} · {x.status.toLowerCase()}
                  {x.method ? ` · ${x.method}` : ""}
                  {x.refundedCents ? ` · refunded ${formatEuro(x.refundedCents)}` : ""}
                  {x.refunds.filter((r) => r.status === "PENDING").length ? " · refund pending" : ""}
                </p>
              ))
            ) : (
              <p className="mut small">No payments yet.</p>
            )}
            {a.receipts.map((r) => (
              <p className="small mut" key={r.id} style={{ margin: "2px 0" }}>
                Receipt {r.number} · {formatEuro(r.totalCents)}
              </p>
            ))}
            {paid && can(user, "payments.refund") ? (
              <ActionForm action={refundAction} success="Refund requested.">
                <input type="hidden" name="id" value={a.id} />
                <div className="row2" style={{ marginTop: 10 }}>
                  <label className="field">
                    Refund amount (€)
                    <input
                      name="amount"
                      inputMode="decimal"
                      defaultValue={((paid.amountCents - paid.refundedCents) / 100).toFixed(2)}
                    />
                  </label>
                  <label className="field">
                    Reason
                    <input name="reason" required />
                  </label>
                </div>
                <p className="small mut">Stripe does not return its fee on refunds.</p>
                <Submit className="btn ghost sm">Refund</Submit>
              </ActionForm>
            ) : null}
          </div>
        </div>
        <div className="col">
          {manage && active ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Change time</h2>
              <ActionForm action={rescheduleAction} success="Moved.">
                <input type="hidden" name="id" value={a.id} />
                <div className="row2">
                  <label className="field">
                    Date
                    <input type="date" name="date" defaultValue={local.date} required />
                  </label>
                  <label className="field">
                    Time
                    <input
                      type="time"
                      name="time"
                      step={900}
                      defaultValue={minutesToHHMM(local.minutes)}
                      required
                    />
                  </label>
                </div>
                <label className="chk">
                  <input type="checkbox" name="notify" defaultChecked /> Email the patient
                </label>
                <Submit className="btn ghost sm">Move appointment</Submit>
              </ActionForm>
            </div>
          ) : null}
          {manage && active ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Cancel</h2>
              <ActionForm action={cancelAction} success="Cancelled." confirm="Cancel this appointment?">
                <input type="hidden" name="id" value={a.id} />
                <label className="field">
                  Reason (required)
                  <input name="reason" required minLength={2} />
                </label>
                {paid && can(user, "payments.refund") ? (
                  <fieldset>
                    <legend>Refund</legend>
                    <div className="radios">
                      <label>
                        <input type="radio" name="refund" value="full" defaultChecked /> Full
                      </label>
                      <label>
                        <input type="radio" name="refund" value="none" /> None
                      </label>
                      <label>
                        <input type="radio" name="refund" value="partial" /> Partial
                      </label>
                    </div>
                    <label className="field">
                      Partial amount (€)
                      <input name="amount" inputMode="decimal" />
                    </label>
                  </fieldset>
                ) : (
                  <input type="hidden" name="refund" value="none" />
                )}
                <label className="chk">
                  <input type="checkbox" name="notify" defaultChecked /> Email the patient
                </label>
                <Submit className="btn ghost sm danger">Cancel appointment</Submit>
              </ActionForm>
            </div>
          ) : null}
          {manage ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Admin note (no clinical details)</h2>
              <ActionForm action={noteAction} success="Note saved.">
                <input type="hidden" name="id" value={a.id} />
                <label className="field">
                  <span className="sr-only">Note</span>
                  <textarea name="note" rows={3} defaultValue={a.staffNote ?? ""} maxLength={500} />
                </label>
                <Submit className="btn ghost sm">Save note</Submit>
              </ActionForm>
              <div style={{ marginTop: 12 }}>
                <LinksButtons id={a.id} />
              </div>
            </div>
          ) : null}
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Emails</h2>
            {a.messages.length ? (
              a.messages.map((m) => (
                <p className="small" key={m.id} style={{ margin: "3px 0" }}>
                  {m.kind.replace(/_/g, " ").toLowerCase()} · {m.status.toLowerCase()} ·{" "}
                  {fmtWhen(m.createdAt)}
                </p>
              ))
            ) : (
              <p className="small mut">None yet.</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
