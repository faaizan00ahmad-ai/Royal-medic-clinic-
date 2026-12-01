import "server-only";
/**
 * Email rendering + job handlers (architecture.md §7). Templates: DB override or
 * code default. Values are escaped; there is no placeholder for health data.
 */
import { db, type Tx } from "@/server/infra/db";
import { sendEmail } from "@/server/infra/email";
import { enqueue, cancelByPrefix } from "@/server/infra/jobs";
import { env } from "@/server/infra/env";
import { getSetting } from "@/server/infra/settings";
import { signManageToken } from "@/server/infra/tokens";
import { DEFAULT_TEMPLATES, fillTemplate, type Placeholder, type TemplateKind } from "@/lib/emailTemplates";
import { formatEuro } from "@/lib/format";
import { ageOn, dbDateToStr, fmtWhen } from "@/lib/time";
import { buildIcs } from "./ics";
import { signBookAgain } from "../patients";

export { buildIcs } from "./ics";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function appUrl(path = ""): string {
  return `${env().APP_URL.replace(/\/$/, "")}${path}`;
}

export function manageUrl(appointmentId: string, version: number): string {
  return appUrl(`/appointment/${signManageToken(appointmentId, version)}`);
}

async function template(kind: TemplateKind) {
  const row = await db.messageTemplate.findUnique({
    where: { kind_channel_locale: { kind, channel: "EMAIL", locale: "en" } },
  });
  return row ? { subject: row.subject, body: row.body } : DEFAULT_TEMPLATES[kind];
}

interface Footer {
  clinicName: string;
  address: string;
  phone: string;
  doctorLine: string;
}

async function footer(): Promise<Footer> {
  const [loc, doc] = await Promise.all([
    db.location.findFirst({ where: { active: true }, orderBy: { sort: "asc" } }),
    db.doctor.findFirst({ where: { showOnSite: true }, orderBy: { sort: "asc" } }),
  ]);
  return {
    clinicName: loc?.name ?? "Royal Medics Clinic",
    address: loc
      ? [loc.addressLine1, loc.addressLine2, `${loc.town} ${loc.eircode}`].filter(Boolean).join(", ")
      : "",
    phone: loc?.phones[0] ?? "",
    doctorLine: doc ? `${doc.name}${doc.imcNumber ? `, Medical Council reg. no. ${doc.imcNumber}` : ""}` : "",
  };
}

/** Plain text -> branded, inline-styled HTML (links made clickable, no images needed). */
function layoutHtml(text: string, f: Footer): string {
  const body = esc(text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#17335b;font-weight:600">$1</a>')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<!doctype html><html lang="en-IE"><body style="margin:0;background:#e6e8ec;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f1a2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#17335b;color:#ffffff;padding:18px 24px;font-family:Georgia,serif;font-size:20px;letter-spacing:3px;border-bottom:5px solid #9b1c2b">ROYAL MEDICS</td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.55">${body}</td></tr>
<tr><td style="padding:16px 24px;background:#f4f4f5;font-size:12px;color:#6b7686;line-height:1.5">${esc(f.clinicName)}, ${esc(f.address)}<br>${esc(f.phone)}${f.doctorLine ? `<br>${esc(f.doctorLine)}` : ""}<br><b style="color:#0f1a2b">Not for emergencies: call 112 or 999.</b></td></tr>
</table></td></tr></table></body></html>`;
}

export async function renderEmail(
  kind: TemplateKind,
  values: Partial<Record<Placeholder, string>>,
  override?: { subject: string; body: string },
  opts?: { childName?: string },
) {
  const t = forChild(override ?? (await template(kind)), opts?.childName);
  const f = await footer();
  const vals = { clinicPhone: f.phone, address: f.address, ...values };
  const subject = fillTemplate(t.subject, vals).replace(/\s+/g, " ").trim();
  const text = `${fillTemplate(t.body, vals).replace(/\n{3,}/g, "\n\n")}\n\n—\n${f.clinicName}, ${f.address}\nNot for emergencies: call 112 or 999.`;
  return { subject, text, html: layoutHtml(fillTemplate(t.body, vals).replace(/\n{3,}/g, "\n\n"), f) };
}

/**
 * Persona 2 (child bookings): the email goes to the parent or guardian, greets them by name and
 * talks about the child's appointment ("Hello Tomasz, Zofia's appointment…"), and says that a
 * parent or guardian must attend. Works on the stored (editable) templates.
 */
export function forChild(t: { subject: string; body: string }, child?: string) {
  if (!child) return t;
  const poss = `${child}’s`;
  const swap = (s: string) => s.replace(/\b[Yy]our (\{service\}|appointment)/g, `${poss} $1`);
  const body = swap(t.body);
  const nl = body.indexOf("\n\n");
  const note = `A parent or guardian must come to the appointment with ${child}.`;
  return {
    subject: swap(t.subject),
    body: nl >= 0 ? `${body.slice(0, nl)}\n\n${note}${body.slice(nl)}` : `${body}\n\n${note}`,
  };
}

/** Under-18 patient with a guardian on record: returns the child's and guardian's first names. */
export function childBooking(a: {
  startsAt: Date;
  patient: {
    firstName: string;
    preferredName: string | null;
    dateOfBirth: Date;
    guardianName: string | null;
  } | null;
}): { child: string; guardian: string } | null {
  const p = a.patient;
  if (!p?.guardianName) return null;
  if (ageOn(dbDateToStr(p.dateOfBirth), a.startsAt.toISOString().slice(0, 10)) >= 18) return null;
  return {
    child: p.preferredName || p.firstName,
    guardian: p.guardianName.trim().split(/\s+/)[0] || p.guardianName,
  };
}

type ApptForEmail = NonNullable<Awaited<ReturnType<typeof loadAppointment>>>;
function loadAppointment(id: string) {
  return db.appointment.findUnique({
    where: { id },
    include: {
      patient: true,
      doctor: true,
      location: true,
      service: true,
      bookedByContact: true,
      payments: true,
    },
  });
}

function paymentText(a: ApptForEmail): string {
  switch (a.paymentStatus) {
    case "PAID":
      return `${formatEuro(a.priceCents)} paid online`;
    case "NOT_REQUIRED":
      return "No payment needed online";
    case "REFUNDED":
      return "Your online payment has been refunded to the same card (5 to 10 days).";
    case "PARTIALLY_REFUNDED":
      return "Part of your online payment has been refunded to the same card.";
    default:
      return a.priceCents > 0 ? `${formatEuro(a.priceCents)} to pay at the clinic` : "Nothing to pay online";
  }
}

export function appointmentValues(a: ApptForEmail): Partial<Record<Placeholder, string>> {
  const loc = a.location;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${loc.addressLine2 ?? loc.addressLine1}, ${loc.town}, ${loc.eircode}, Ireland`)}`;
  return {
    name:
      childBooking(a)?.guardian ||
      a.patient?.preferredName ||
      a.patient?.firstName ||
      a.bookedByContact?.name ||
      "there",
    service: a.serviceName,
    when: fmtWhen(a.startsAt, loc.timezone),
    doctor: a.doctor.name,
    ref: a.reference,
    link: manageUrl(a.id, a.manageTokenVersion),
    directions,
    payment: paymentText(a),
    bookAgain: a.patient ? appUrl(`/book?again=${signBookAgain(a.patient.id)}`) : appUrl("/book"),
    instructions: a.service.preVisitInstructions
      ? `\nBefore your appointment: ${a.service.preVisitInstructions}\n`
      : "",
  };
}

/** Recipient: the booking contact (e.g. parent) or the patient. */
function recipient(a: ApptForEmail): string | null {
  if (childBooking(a) && a.patient?.guardianEmail) return a.patient.guardianEmail;
  return a.bookedByContact?.email ?? a.patient?.email ?? null;
}

// ───────────────────────── Job handlers ─────────────────────────

export async function handleEmailJob(payload: Record<string, unknown>): Promise<void> {
  const kind = String(payload.kind) as TemplateKind;
  const appointmentId = typeof payload.appointmentId === "string" ? payload.appointmentId : undefined;
  const enquiryId = typeof payload.enquiryId === "string" ? payload.enquiryId : undefined;
  const key = typeof payload.key === "string" ? payload.key : undefined;

  if (appointmentId) {
    const a = await loadAppointment(appointmentId);
    if (!a || !a.patient) return;
    const values = appointmentValues(a);
    if (kind === "CLINIC_NOTIFICATION") {
      const r = await renderEmail(kind, {
        ref: a.reference,
        when: values.when,
        payment: (typeof payload.event === "string" ? payload.event : a.status).toLowerCase(),
      });
      await sendEmail({
        kind,
        to: env().CLINIC_NOTIFY_EMAIL,
        ...r,
        appointmentId: a.id,
        idempotencyKey: key,
      });
      return;
    }
    if (kind === "CANCELLED") values.link = appUrl("/book");
    const to = recipient(a);
    if (!to || to.endsWith("@invalid.local")) return;
    const r = await renderEmail(kind, values, undefined, { childName: childBooking(a)?.child });
    const withIcs = kind === "BOOKING_CONFIRMATION" || kind === "RESCHEDULED";
    await sendEmail({
      kind,
      to,
      ...r,
      appointmentId: a.id,
      idempotencyKey: key,
      replyTo: a.location.email,
      attachments: withIcs
        ? [
            {
              filename: "appointment.ics",
              content: buildIcs(a, values.link ?? ""),
              contentType: "text/calendar; charset=utf-8; method=PUBLISH",
            },
          ]
        : undefined,
    });
    if (kind === "BOOKING_CONFIRMATION")
      await db.appointment.update({ where: { id: a.id }, data: { confirmationSentAt: new Date() } });
    return;
  }

  if (enquiryId) {
    const e = await db.enquiry.findUnique({ where: { id: enquiryId } });
    if (!e) return;
    if (kind === "ENQUIRY_AUTOREPLY") {
      const r = await renderEmail(kind, { name: e.name.split(" ")[0] ?? e.name });
      await sendEmail({ kind, to: e.email, ...r, idempotencyKey: key });
    } else {
      const r = await renderEmail("CLINIC_NOTIFICATION", {
        ref: "contact form",
        when: fmtWhen(e.createdAt),
        payment: "new enquiry",
      });
      await sendEmail({
        kind: "CLINIC_NOTIFICATION",
        to: env().CLINIC_NOTIFY_EMAIL,
        ...r,
        idempotencyKey: key,
      });
    }
  }
}

export async function handleReminderJob(payload: Record<string, unknown>): Promise<void> {
  const id = String(payload.appointmentId);
  const offsetMin = Number(payload.offsetMin);
  const a = await loadAppointment(id);
  // Re-check state: only still-confirmed appointments at the same time get reminders.
  if (!a || !a.patient || !["CONFIRMED"].includes(a.status) || a.startsAt.toISOString() !== payload.startsAt)
    return;
  const kind: TemplateKind = offsetMin >= 600 ? "REMINDER_24H" : "REMINDER_2H";
  const to = recipient(a);
  if (!to || to.endsWith("@invalid.local")) return;
  const r = await renderEmail(kind, appointmentValues(a));
  await sendEmail({
    kind,
    to,
    ...r,
    appointmentId: a.id,
    idempotencyKey: `${kind}:${a.id}:${a.startsAt.toISOString()}`,
  });
  await db.appointment.update({
    where: { id: a.id },
    data: kind === "REMINDER_24H" ? { reminder24hSentAt: new Date() } : { reminder2hSentAt: new Date() },
  });
}

// ───────────────────────── Enqueue helpers (inside business transactions) ─────────────────────────

export async function enqueueConfirmation(
  tx: Tx,
  a: { id: string; startsAt: Date },
  opts: { notifyClinic?: boolean; event?: string } = {},
) {
  const key = a.startsAt.toISOString();
  await enqueue(tx, [
    {
      type: "email.send",
      payload: { kind: "BOOKING_CONFIRMATION", appointmentId: a.id, key: `confirm:${a.id}:${key}` },
      idempotencyKey: `confirm:${a.id}:${key}`,
    },
    ...(opts.notifyClinic === false
      ? []
      : [
          {
            type: "email.send",
            payload: {
              kind: "CLINIC_NOTIFICATION",
              appointmentId: a.id,
              event: opts.event ?? "new online booking",
              key: `clinic:${a.id}:${key}`,
            },
            idempotencyKey: `clinic:${a.id}:${key}`,
          },
        ]),
  ]);
  await enqueueReminders(tx, a);
}

export async function enqueueReminders(tx: Tx, a: { id: string; startsAt: Date }) {
  const booking = await getSetting("booking", tx);
  const now = Date.now();
  await enqueue(
    tx,
    booking.reminderOffsetsMin
      .map((offsetMin) => ({ offsetMin, runAt: new Date(a.startsAt.getTime() - offsetMin * 60_000) }))
      .filter((r) => r.runAt.getTime() > now)
      .map((r) => ({
        type: "reminder.send",
        payload: { appointmentId: a.id, offsetMin: r.offsetMin, startsAt: a.startsAt.toISOString() },
        runAt: r.runAt,
        idempotencyKey: `reminder:${r.offsetMin}:${a.id}:${a.startsAt.toISOString()}`,
      })),
  );
}

export async function cancelReminders(tx: Tx, appointmentId: string) {
  for (const off of [1440, 120, 180, 60, 2880]) await cancelByPrefix(tx, `reminder:${off}:${appointmentId}:`);
}

export async function enqueueAppointmentEmail(
  tx: Tx,
  kind: TemplateKind,
  a: { id: string; startsAt: Date },
  extra: Record<string, unknown> = {},
) {
  const key = `${kind}:${a.id}:${a.startsAt.toISOString()}:${Date.now()}`;
  await enqueue(tx, {
    type: "email.send",
    payload: { kind, appointmentId: a.id, key, ...extra },
    idempotencyKey: key,
  });
}

/** Direct (non-queued) send for one-time codes and staff tokens: secrets never sit in the job table. */
export async function sendDirect(
  kind: TemplateKind,
  to: string,
  values: Partial<Record<Placeholder, string>>,
) {
  const r = await renderEmail(kind, values);
  await sendEmail({ kind, to, ...r });
}
