/**
 * Default email templates (prototype TEMPL + system emails). Admin can override the
 * subject/body in MessageTemplate. Placeholders are a closed whitelist; there is
 * deliberately NO placeholder for health data or questionnaire content.
 */
export const PLACEHOLDERS = [
  "name",
  "service",
  "when",
  "doctor",
  "ref",
  "link",
  "address",
  "directions",
  "clinicPhone",
  "code",
  "payment",
  "instructions",
] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];

export type TemplateKind =
  | "BOOKING_CONFIRMATION"
  | "REMINDER_24H"
  | "REMINDER_2H"
  | "RESCHEDULED"
  | "CANCELLED"
  | "ENQUIRY_AUTOREPLY"
  | "CLINIC_NOTIFICATION"
  | "PATIENT_OTP"
  | "STAFF_INVITE"
  | "PASSWORD_RESET"
  | "TEST";

export const TEMPLATE_LABELS: Record<TemplateKind, string> = {
  BOOKING_CONFIRMATION: "Booking confirmation",
  REMINDER_24H: "Reminder, 24 hours before",
  REMINDER_2H: "Reminder, 2 hours before",
  RESCHEDULED: "Appointment moved",
  CANCELLED: "Appointment cancelled",
  ENQUIRY_AUTOREPLY: "Contact form acknowledgement",
  CLINIC_NOTIFICATION: "Clinic notification (to reception)",
  PATIENT_OTP: "One-time code",
  STAFF_INVITE: "Staff invitation",
  PASSWORD_RESET: "Password reset",
  TEST: "Test email",
};

export const DEFAULT_TEMPLATES: Record<TemplateKind, { subject: string; body: string }> = {
  BOOKING_CONFIRMATION: {
    subject: "Your appointment is confirmed: {when}",
    body: "Hello {name},\n\nYour {service} with {doctor} is confirmed for {when} at Royal Medics, {address}.\n\nReference: {ref}\nPayment: {payment}\n{instructions}\nChange or cancel (free until 24 hours before): {link}\nDirections: {directions}\n\nPlease bring photo ID. Running late? Call {clinicPhone}.",
  },
  REMINDER_24H: {
    subject: "Reminder: appointment tomorrow, {when}",
    body: "Hello {name},\n\nA reminder of your {service} tomorrow, {when}, at {address}.\n{instructions}\nChange or cancel (free until 24 hours before): {link}",
  },
  REMINDER_2H: {
    subject: "Your appointment is today at {when}",
    body: "Hello {name},\n\nSee you today at {when} for your {service}.\nWe are on the first floor, above Careline Pharmacy. Directions: {directions}\n\nRunning late? Call {clinicPhone}.",
  },
  RESCHEDULED: {
    subject: "Your appointment has moved to {when}",
    body: "Hello {name},\n\nYour {service} is now on {when}. Reference {ref}.\n\nManage: {link}",
  },
  CANCELLED: {
    subject: "Your appointment was cancelled",
    body: "Hello {name},\n\nYour {service} ({ref}) on {when} has been cancelled. {payment}\n\nBook again: {link}",
  },
  ENQUIRY_AUTOREPLY: {
    subject: "We received your message",
    body: "Hello {name},\n\nThank you for contacting Royal Medics. We reply within one working day.\n\nPlease do not send health details by email. If you need to see a doctor, book online or call {clinicPhone}.",
  },
  CLINIC_NOTIFICATION: {
    subject: "Booking update {ref}: {when}",
    body: "Booking update for reference {ref} at {when} ({payment}).\n\nOpen the admin to see the details. No patient details are included in this email.",
  },
  PATIENT_OTP: {
    subject: "Your Royal Medics code: {code}",
    body: "Your one-time code is {code}.\n\nIt expires in 10 minutes. If you did not ask for this code, you can ignore this email.",
  },
  STAFF_INVITE: {
    subject: "You have been invited to the Royal Medics admin",
    body: "Hello {name},\n\nYou have been invited to the Royal Medics clinic admin. Set your password here (link valid for 72 hours):\n{link}",
  },
  PASSWORD_RESET: {
    subject: "Reset your Royal Medics admin password",
    body: "Hello {name},\n\nUse this link to set a new password (valid for 1 hour):\n{link}\n\nIf you did not ask for this, contact the clinic owner.",
  },
  TEST: { subject: "Test email from Royal Medics", body: "Hello {name},\n\nThis is a test email. Sample booking: {service}, {when}, reference {ref}." },
};

/** Unknown placeholders are rejected when an admin saves a template. */
export function unknownPlaceholders(text: string): string[] {
  const found = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
  return [...new Set(found.filter((p) => !(PLACEHOLDERS as readonly string[]).includes(p)))];
}

export function fillTemplate(text: string, values: Partial<Record<Placeholder, string>>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => {
    const v = values[k as Placeholder];
    return v === undefined ? m : v;
  });
}

export const SAMPLE_VALUES: Record<Placeholder, string> = {
  name: "Aoife",
  service: "GP Consultation",
  when: "Fri 4 Dec, 18:15",
  doctor: "Dr Khalid Siddig",
  ref: "RM-7K3Q9P",
  link: "https://www.royalclinicmedics.ie/appointment/…",
  address: "First Floor, above Careline Pharmacy, 29 Barronstrand Street, Waterford X91 W68E",
  directions: "https://www.google.com/maps/dir/?api=1&destination=29+Barronstrand+Street+Waterford",
  clinicPhone: "051 876531",
  code: "123456",
  payment: "€60 to pay at the clinic",
  instructions: "",
};
