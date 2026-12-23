/**
 * Editable content blocks (ContentBlock key -> value) with zod shapes and defaults.
 * The DB overrides these; the defaults keep pages rendering on a fresh database.
 * Legal texts are DRAFTS for the clinic's solicitor to approve before launch.
 */
import { z } from "zod";

const md = z.object({ markdown: z.string().max(40_000) });

export const CONTENT_SCHEMAS = {
  banner: z.object({ on: z.boolean(), text: z.string().max(200) }),
  "home.hero": z.object({
    title: z.string().max(120),
    intro: z.string().max(400),
    imageUrl: z.string().optional(),
  }),
  "home.why": z.array(z.object({ title: z.string().max(60), text: z.string().max(120) })).max(6),
  "about.story": md,
  "about.quals": z
    .array(z.object({ abbr: z.string().max(6), title: z.string().max(80), detail: z.string().max(160) }))
    .max(10),
  "about.memberships": z
    .array(z.object({ abbr: z.string().max(6), title: z.string().max(80), detail: z.string().max(160) }))
    .max(10),
  "doctors.soon": z.object({ show: z.boolean() }),
  "contact.intro": z.object({ text: z.string().max(400) }),
  "booking.emergencyNotice": md,
  "booking.questionnaireIntro": md,
  "legal.privacy": md,
  "legal.terms": md,
  "legal.cookies": md,
  "legal.cancellation": md,
  "legal.accessibility": md,
} as const;
export type ContentKey = keyof typeof CONTENT_SCHEMAS;
export type ContentValue<K extends ContentKey> = z.infer<(typeof CONTENT_SCHEMAS)[K]>;

const DRAFT = "_Draft for the clinic's solicitor to review before launch._\n\n";

export const CONTENT_DEFAULTS: { [K in ContentKey]: ContentValue<K> } = {
  banner: { on: false, text: "" },
  "home.hero": {
    title: "Private GP and specialist care in Dublin.",
    intro:
      "Book in minutes. See the price, pick a free time and confirm. Friday and Saturday evening clinics until 10pm.",
  },
  "home.why": [
    { title: "Evening clinics", text: "Friday and Saturday until 10pm" },
    { title: "Experienced medical team", text: "GPs and consultants across specialties" },
    { title: "Transparent pricing", text: "Clear fees, no hidden costs" },
    { title: "Patient-focused", text: "Every patient treated with dignity" },
  ],
  "about.story": {
    markdown:
      "Royal Medics is a private medical clinic in Dublin that brings general practice and specialist care together under one roof. Our multidisciplinary medical team of GPs and consultants across a range of specialties provides comprehensive, patient-centred care to individuals and families at every stage of life.\n\nEach doctor brings their own expertise, from chronic disease management and preventative medicine to heart health, skin, women's and men's health. We work as one team, so you see the right clinician and leave with clear next steps.\n\nWe are committed to ongoing professional development and follow current evidence-based guidelines.",
  },
  "about.quals": [
    { abbr: "MB", title: "MB BCh BAO", detail: "Bachelor of Medicine, University of Khartoum" },
    { abbr: "MR", title: "MRCGP", detail: "Member of the Royal College of General Practitioners" },
    { abbr: "MI", title: "MICGP", detail: "Member of the Irish College of General Practitioners" },
    { abbr: "DCH", title: "Diploma in Child Health", detail: "RCPI, Dublin" },
  ],
  "about.memberships": [
    { abbr: "IMC", title: "Irish Medical Council", detail: "Registered Medical Practitioner" },
    { abbr: "ICGP", title: "Irish College of GPs", detail: "Member (MICGP)" },
    { abbr: "RCGP", title: "Royal College of GPs", detail: "Member (MRCGP)" },
  ],
  "doctors.soon": { show: true },
  "contact.intro": {
    text: "Royal Medics is opening in Dublin. We are finalising our clinic premises and will publish the full address here soon. In the meantime, call, email or send us a message.",
  },
  "booking.emergencyNotice": {
    markdown:
      "**This clinic is not an emergency department.** If you have severe chest pain, severe difficulty breathing, signs of a stroke, uncontrolled bleeding or any other life-threatening symptoms, **call 112 or 999** now or go to your nearest Emergency Department. Do not book online.",
  },
  "booking.questionnaireIntro": {
    markdown:
      "These questions help the doctor prepare for your appointment. They are **not a diagnosis, triage or emergency service**. Your answers are encrypted and seen only by the clinical team, and are never sent by email.",
  },
  "legal.privacy": {
    markdown:
      DRAFT +
      "## Who we are\n\nRoyal Medics Clinic, Dublin (full address to be published before the clinic opens), is the data controller for the personal data described here. Contact us at the clinic email address or phone number shown on this website for any privacy question.\n\n## What we collect and why\n\n- **Booking and registration details** (name, date of birth, sex at birth, contact details, address, Eircode, and optional details such as your GP, emergency contact and medical card or insurance details) to provide your care and manage appointments. Lawful basis: GDPR Article 6(1)(b) and (c), and Article 9(2)(h) with section 52 of the Data Protection Act 2018 for health data.\n- **Pre-consultation health questionnaire answers and documents you upload**, so the doctor can prepare for your appointment. Same lawful basis. We do not rely on consent for this processing.\n- **Payment records**. Card details are collected by Stripe; we never see or store your card number.\n- **Contact form messages**, to reply to you.\n- **Marketing emails** only if you opt in (Article 6(1)(a)); you can withdraw at any time.\n- **Website analytics** only if you accept analytics cookies.\n- **Security logs** (for example sign-ins and access to records) under our legitimate interest in keeping your data safe.\n\n## Remembering your details on your device\n\nIf you tick “Remember my details on this device” when booking, we set a cookie (rm_device) holding a random code for 90 days so the booking form can recognise you on that device. We store only a scrambled (hashed) version of the code. You can remove it at any time with “Not you? Forget this device”. Booking confirmation and reminder emails also contain a personal “Book again” link, valid for 30 days, that fills in your details; do not forward it.\n\n## Who we share it with\n\nOur processors, under data processing agreements: Vercel (hosting, EU region), Supabase (database and file storage, Ireland), Resend (email, EU region), Stripe Payments Europe (payments, Ireland) and Google (maps, reviews and analytics, only as described in our cookie policy). Where a processor may transfer data outside the EEA, Standard Contractual Clauses or the EU-US Data Privacy Framework apply. We share clinical information with other healthcare providers (for example a hospital or your GP) only when needed for your care.\n\n## How long we keep it\n\nMedical records are kept for at least 8 years after your last contact (for children, until their 25th birthday or 8 years after last contact if later). Unfinished bookings are deleted after 30 days, contact messages after 2 years and email logs after 12 months.\n\n## Your rights\n\nYou can ask for a copy of your data, ask us to correct it, restrict or object to processing, or ask for erasure where the law allows (we must keep medical records for the periods above). We reply within one month. You can also complain to the Data Protection Commission (www.dataprotection.ie).\n\n## Security\n\nHealth answers and documents are encrypted, access is limited to authorised staff by role, every access to clinical information is logged, and health information is never sent by email.",
  },
  "legal.terms": {
    markdown:
      DRAFT +
      "## Using this website\n\nThe content of this website is general information and is not medical advice. It may change without notice.\n\n## Booking\n\n- Prices are shown before you book and are the prices charged on the day.\n- Online payments are taken by Stripe. Some services can also be paid at the clinic.\n- A booking is confirmed when you receive the confirmation email.\n- You must give accurate details. A parent or guardian must book for patients under 16 and attend with them.\n\n## Not an emergency service\n\nThis clinic and website are not for emergencies. Call 112 or 999.\n\n## Liability\n\nNothing in these terms limits liability that cannot be limited by law.",
  },
  "legal.cookies": {
    markdown:
      DRAFT +
      '## Cookies we use\n\n| Cookie | Purpose | Type | Lasts |\n|---|---|---|---|\n| rm_consent | Remembers your cookie choices | Necessary | 6 months |\n| rm_hold | Holds your chosen appointment time while you book | Necessary | Up to 1 hour |\n| rm_device | Remembers your details on this device, only if you tick “Remember my details on this device” when booking. Clear it with “Not you? Forget this device” | Functional (your explicit choice) | 90 days |\n| rm_session | Keeps staff signed in to the admin | Necessary | Up to 12 hours |\n| _ga, _ga_* | Google Analytics, only if you accept analytics | Analytics | Up to 2 months |\n\nGoogle Maps is only loaded if you click "Load map" or accept map cookies; Google may then set its own cookies.\n\nThe booking, appointment and admin pages never load analytics.\n\nYou can change your choice at any time with the **Cookie settings** link in the footer.',
  },
  "legal.cancellation": {
    markdown:
      DRAFT +
      "## Changing or cancelling\n\n- You can change or cancel free of charge up to **24 hours** before your appointment, using the link in your confirmation email.\n- If you paid online and cancel in time, we refund the full amount to the same card automatically (refunds take 5 to 10 days to appear).\n- Inside 24 hours, please phone the clinic.\n- If the clinic has to cancel, we will contact you and refund any online payment in full.",
  },
  "legal.accessibility": {
    markdown:
      DRAFT +
      "## Getting to us\n\nOur Dublin clinic address, with access details, will be published here before we open. Please phone us before your visit if you need help with access so we can make arrangements.\n\n## This website\n\nWe aim to meet WCAG 2.2 AA. Every page works with a keyboard and screen reader, and text can be enlarged to 200%. If something does not work for you, please tell us by phone or email.",
  },
};
