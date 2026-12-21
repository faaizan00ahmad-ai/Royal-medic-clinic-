/**
 * Seed catalogue: categories and services. Prices/durations come from the current
 * site (research.md §2) and the approved prototype. Items flagged in research as
 * conflicting (Urgent Care €60 vs €70) use the live-site value and are listed in
 * docs/dev-notes.md for the clinic to confirm. All editable in admin.
 */
export interface SeedService {
  slug: string;
  name: string;
  category: string;
  short: string;
  durationMin?: number;
  priceCents?: number | null;
  priceText?: string | null;
  bookable?: boolean;
  paymentMode?: "ONLINE_ONLY" | "CLINIC_ONLY" | "BOTH";
  channels?: ("IN_PERSON" | "PHONE")[];
  highlights?: string[];
  eligibilityNote?: string;
  preVisit?: string;
  showOnPrices?: boolean;
  seoTitle?: string;
  requiresGeneral?: boolean;
}

export const CATEGORIES = [
  { slug: "gp", name: "GP and urgent care", blurb: "Consultations, same-day care and certificates", sort: 1 },
  { slug: "assessments", name: "Assessments", blurb: "Focused assessments for specific concerns", sort: 2 },
  { slug: "womens-mens", name: "Women's and men's health", blurb: "Care at every stage of life", sort: 3 },
  { slug: "sexual-health", name: "Sexual health", blurb: "Confidential testing and advice", sort: 4 },
  {
    slug: "tests",
    name: "Tests, screening and procedures",
    blurb: "Prices shown are starting prices",
    sort: 5,
  },
  { slug: "packages", name: "Screening packages", blurb: "Several checks in one visit", sort: 6 },
  { slug: "care", name: "Care and consultations", blurb: "What we treat and how long it takes", sort: 7 },
  {
    slug: "consultants",
    name: "Consultant clinics",
    blurb: "Specialist consultations and tests with our consultants",
    sort: 8,
  },
] as const;

export const SERVICES: SeedService[] = [
  // ── Bookable online (prototype "S" list + priced items) ──
  {
    slug: "gp-consultation",
    name: "GP Consultation",
    category: "gp",
    short: "Comprehensive in-person general practice consultation.",
    priceCents: 6500,
    bookable: true,
    highlights: [
      "One main concern per appointment",
      "Prescriptions and referrals as needed",
      "Free changes up to 24 hours before",
    ],
    seoTitle: "GP Consultation Dublin · Same Price Evenings · Royal Medics",
  },
  {
    slug: "phone-consultation",
    name: "Phone Consultation",
    category: "gp",
    short: "Remote GP appointment by secure phone call, where suitable.",
    priceCents: 5000,
    bookable: true,
    channels: ["PHONE"],
    paymentMode: "ONLINE_ONLY",
    highlights: ["The doctor phones you at your appointment time", "Have your medication list ready"],
  },
  {
    slug: "urgent-care",
    name: "Urgent Care",
    category: "gp",
    short: "Same-day assessment for problems that need a doctor today but are not life-threatening.",
    priceCents: 8000,
    bookable: true,
    highlights: [
      "Same-day appointments where available",
      "Not an emergency department: call 112 or 999 for emergencies",
    ],
    seoTitle: "Urgent Care GP Dublin · Same Day · Royal Medics",
  },
  {
    slug: "blood-collection",
    name: "Blood Collection",
    category: "tests",
    short: "Blood sample collection and laboratory testing.",
    priceCents: 4000,
    priceText: "From €40",
    bookable: true,
    preVisit: "Some blood tests need fasting for 8–12 hours (water only). Bring your request form or letter.",
    highlights: ["Bring your request form", "Lab fees per test may apply"],
  },
  {
    slug: "sick-certificate",
    name: "Sick Certificate",
    category: "gp",
    short: "Certificate for workplace or school absence, for follow-up of a recent consultation here.",
    priceCents: 3000,
    bookable: true,
    channels: ["PHONE", "IN_PERSON"],
    eligibilityNote:
      "Sick certificates are for follow-up of a recent consultation at this clinic only. Otherwise please book a GP Consultation first.",
  },
  {
    slug: "driving-medical",
    name: "Driving Licence Medical",
    category: "tests",
    short: "NDLS driving licence medical report (D501), including taxi/SPSV where applicable.",
    durationMin: 30,
    priceCents: 7000,
    bookable: true,
    preVisit:
      "Bring your glasses or contact lenses, photo ID and the NDLS medical report form if you have it.",
    seoTitle: "Driving Licence Medical Dublin · NDLS Forms · Royal Medics",
  },
  {
    slug: "heart-screening",
    name: "Heart Screening",
    category: "tests",
    short: "ECG, cholesterol, blood pressure and cardiovascular risk assessment.",
    durationMin: 30,
    priceCents: 10000,
    priceText: "From €100",
    bookable: true,
  },

  // ── Service pages (research-seo-content §1.3), enquire / phone to book ──
  {
    slug: "chest-pain-cardiac-assessment",
    name: "Chest Pain and Cardiac Assessment",
    category: "assessments",
    short:
      "Assessment of non-urgent, recurring chest discomfort and heart risk factors. Not for chest pain happening now.",
    durationMin: 30,
    priceText: "Contact us",
  },
  {
    slug: "palpitations-assessment",
    name: "Palpitations Assessment",
    category: "assessments",
    short: "Assessment of a racing, pounding or irregular heartbeat, with ECG where needed.",
    durationMin: 30,
    priceText: "Contact us",
  },
  {
    slug: "respiratory-assessment",
    name: "Respiratory Assessment",
    category: "assessments",
    short: "Cough, wheeze, asthma and COPD reviews and breathing tests where available.",
    durationMin: 30,
    priceText: "Contact us",
  },
  {
    slug: "endocrine-check-up",
    name: "Endocrine Check-up (Diabetes and Thyroid)",
    category: "assessments",
    short: "Diabetes and thyroid checks and reviews, with blood tests as needed.",
    durationMin: 30,
    priceText: "Contact us",
  },
  {
    slug: "womens-health",
    name: "Women's Health",
    category: "womens-mens",
    short: "Smear tests, contraception, periods, menopause and more.",
    durationMin: 20,
    priceCents: 6000,
    priceText: "From €60",
  },
  {
    slug: "smear-test",
    name: "Cervical Smear Test",
    category: "womens-mens",
    short: "Cervical screening (CervicalCheck eligibility to be confirmed by the clinic).",
    durationMin: 20,
    priceText: "Contact us",
    showOnPrices: false,
  },
  {
    slug: "mens-health",
    name: "Men's Health",
    category: "womens-mens",
    short: "Prostate checks, testosterone, lifestyle and wellbeing.",
    durationMin: 20,
    priceCents: 6000,
    priceText: "From €60",
  },
  {
    slug: "sti-screening",
    name: "STD/STI Clinic",
    category: "sexual-health",
    short: "Full STI screening with blood tests and swabs, examination and treatment if needed.",
    durationMin: 45,
    priceText: "€180",
    seoTitle: "STI Test Dublin · Confidential Screening · Royal Medics",
  },
  {
    slug: "occupational-health",
    name: "Occupational Health Assessment",
    category: "tests",
    short: "Pre-employment, fitness-to-work and occupational medicals.",
    durationMin: 30,
    priceCents: 7000,
    priceText: "From €70",
  },
  {
    slug: "medicals",
    name: "Medicals",
    category: "tests",
    short: "Driving, employment and pre-travel medical certificates.",
    durationMin: 30,
    priceCents: 7000,
    priceText: "From €70",
    showOnPrices: true,
  },
  {
    slug: "preventive-health-screening",
    name: "Preventive Health Screening",
    category: "packages",
    short: "Check-ups to detect risk factors early, from single checks to full packages.",
    durationMin: 30,
    priceCents: 9000,
    priceText: "From €90",
  },
  {
    slug: "genetic-screening",
    name: "Genetic Screening",
    category: "tests",
    short: "Discussion of family history and referral for appropriate genetic testing.",
    durationMin: 30,
    priceText: "Contact us",
  },
  {
    slug: "premarital-couples-screening",
    name: "Premarital and Couples Screening",
    category: "sexual-health",
    short: "Health checks for couples planning marriage or a family.",
    durationMin: 30,
    priceText: "Contact us",
  },
  {
    slug: "minor-surgery",
    name: "Minor Surgical Procedures",
    category: "tests",
    short: "Lumps, cysts, ingrown nails and minor procedures.",
    durationMin: 30,
    priceText: "See pricing",
  },
  {
    slug: "dermatology",
    name: "Dermatology",
    category: "assessments",
    short: "Rashes, eczema, acne, psoriasis and skin checks.",
    durationMin: 15,
    priceCents: 6000,
    priceText: "From €60",
  },
  {
    slug: "mole-check",
    name: "Mole Check",
    category: "assessments",
    short: "Examination of moles and skin lesions you are worried about.",
    durationMin: 15,
    priceText: "Contact us",
    showOnPrices: false,
  },
  {
    slug: "blood-tests",
    name: "Blood Tests and Diagnostic Investigations",
    category: "tests",
    short: "Comprehensive diagnostic blood panels and screening.",
    priceCents: 4000,
    priceText: "From €40",
  },
  {
    slug: "repeat-prescription",
    name: "Repeat Prescription",
    category: "gp",
    short: "10 minutes by phone, for existing patients.",
    durationMin: 10,
    priceCents: 2500,
    requiresGeneral: false,
  },

  // ── Dublin price list (client's Dublin price comparison, 21 Dec 2026): services added ──
  {
    slug: "weekend-gp-consultation",
    name: "Weekend GP Consultation",
    category: "gp",
    short: "GP consultation at the weekend rate. Call us to book a weekend appointment.",
    priceCents: 7500,
  },
  {
    slug: "video-consultation",
    name: "Video Consultation",
    category: "gp",
    short:
      "Secure video appointment with a doctor, where clinically suitable. Call or message us to arrange.",
    priceCents: 5500,
  },
  {
    slug: "gp-follow-up",
    name: "GP Follow-up",
    category: "gp",
    short: "Review of the same issue within two weeks of your consultation here.",
    priceCents: 4500,
  },
  {
    slug: "nurse-consultation",
    name: "Nurse Consultation",
    category: "gp",
    short: "Appointment with our practice nurse. Ask us what can be done at a nurse visit.",
    priceCents: 4000,
  },
  {
    slug: "ecg",
    name: "ECG (Heart Tracing)",
    category: "tests",
    short: "A 12-lead heart tracing. Ask us whether you also need a consultation.",
    priceCents: 5000,
  },
  {
    slug: "holter-24h",
    name: "24-Hour Holter ECG",
    category: "tests",
    short:
      "Heart rhythm recorded for 24 hours while you go about your day. Separate from blood pressure monitoring.",
    durationMin: 30,
    priceCents: 15000,
  },
  {
    slug: "holter-48h",
    name: "48-Hour Holter ECG",
    category: "tests",
    short: "Heart rhythm recorded for 48 hours, for symptoms that come and go.",
    durationMin: 30,
    priceCents: 18000,
  },
  {
    slug: "spirometry",
    name: "Spirometry",
    category: "tests",
    short: "Breathing test for asthma, COPD and breathlessness.",
    durationMin: 30,
    priceCents: 8000,
  },
  {
    slug: "consultant-cardiology",
    name: "Consultant Cardiology Consultation",
    category: "consultants",
    short: "First appointment with a consultant cardiologist.",
    durationMin: 30,
    priceCents: 23000,
  },
  {
    slug: "consultant-cardiology-follow-up",
    name: "Consultant Cardiology Follow-up",
    category: "consultants",
    short: "Follow-up appointment with your consultant cardiologist.",
    durationMin: 20,
    priceCents: 15000,
  },
  {
    slug: "consultant-cardiology-ecg",
    name: "Consultant Cardiology + ECG",
    category: "consultants",
    short: "Consultant cardiology consultation with an ECG in the same visit.",
    durationMin: 45,
    priceCents: 26000,
  },
  {
    slug: "consultant-cardiology-ecg-echo",
    name: "Consultant Cardiology + ECG + Echo",
    category: "consultants",
    short: "Consultant consultation, ECG and echocardiogram with report, in one visit.",
    durationMin: 60,
    priceCents: 45000,
    priceText: "From €450",
  },
  {
    slug: "consultant-endocrinology",
    name: "Consultant Endocrinology Consultation",
    category: "consultants",
    short: "First appointment with a consultant endocrinologist (diabetes, thyroid and hormones).",
    durationMin: 30,
    priceCents: 23000,
  },
  {
    slug: "consultant-endocrinology-follow-up",
    name: "Consultant Endocrinology Follow-up",
    category: "consultants",
    short: "Follow-up appointment with your consultant endocrinologist.",
    durationMin: 20,
    priceCents: 15000,
  },
  {
    slug: "consultant-video-consultation",
    name: "Consultant Video Consultation",
    category: "consultants",
    short: "Video appointment with a consultant, where clinically appropriate.",
    durationMin: 20,
    priceCents: 15000,
    priceText: "From €150",
  },
  {
    slug: "diabetes-assessment",
    name: "Comprehensive Diabetes Assessment",
    category: "consultants",
    short: "In-depth diabetes review. The tests you need decide the final price.",
    durationMin: 45,
    priceCents: 18000,
    priceText: "From €180",
  },
  {
    slug: "consultant-dermatology",
    name: "Consultant Dermatology Consultation",
    category: "consultants",
    short: "Appointment with a consultant dermatologist for skin, hair and nail conditions.",
    durationMin: 30,
    priceCents: 19500,
    priceText: "From €195",
  },

  // ── Packages (prototype PKG) ──
  {
    slug: "mens-health-package",
    name: "Men's Health Package",
    category: "packages",
    short: "PSA, testosterone, lipids, blood pressure and lifestyle review.",
    durationMin: 30,
    priceCents: 18000,
    priceText: "From €180",
  },
  {
    slug: "heart-screening-package",
    name: "Heart Screening Package",
    category: "packages",
    short: "ECG, cholesterol, BP and full cardiovascular risk scoring.",
    durationMin: 30,
    priceCents: 15000,
    priceText: "From €150",
  },
  {
    slug: "fatigue-package",
    name: "Fatigue Package",
    category: "packages",
    short: "Thyroid, iron, B12, vitamin D and full blood count panel.",
    durationMin: 30,
    priceCents: 10000,
    priceText: "From €100",
  },
  {
    slug: "diabetes-check",
    name: "Diabetes Check",
    category: "packages",
    short: "HbA1c, fasting glucose, kidney function and weight review.",
    durationMin: 30,
    priceCents: 9000,
    priceText: "From €90",
  },
  {
    slug: "executive-health-check",
    name: "Executive Health Check",
    category: "packages",
    short: "Comprehensive full-body screen for complete peace of mind.",
    durationMin: 60,
    priceCents: 25000,
    priceText: "From €250",
  },

  // ── Care areas (prototype CATS), information pages ──
  {
    slug: "general-consultations",
    name: "General Consultations",
    category: "care",
    short: "Consultations for acute illnesses, ongoing conditions and general health queries.",
    highlights: ["Illness assessment and diagnosis", "Prescription management"],
    showOnPrices: false,
  },
  {
    slug: "preventative-care",
    name: "Preventative Care",
    category: "care",
    short: "A proactive approach to diet, exercise, mental health and chronic disease prevention.",
    highlights: [
      "Lifestyle and wellness advice",
      "Chronic disease management",
      "Mental health support",
      "Weight management guidance",
    ],
    showOnPrices: false,
  },
  {
    slug: "vaccinations",
    name: "Vaccinations",
    category: "care",
    short: "Routine and travel vaccinations for adults and children, including COVID-19 boosters.",
    highlights: ["Flu vaccinations", "Travel vaccines", "Childhood immunisation"],
    priceText: "Contact us",
  },
  {
    slug: "paediatric-care",
    name: "Paediatric Care",
    category: "care",
    short: "Friendly, child-centred consultations for infants, children and adolescents.",
    highlights: ["Child development checks", "Childhood illness"],
    showOnPrices: false,
  },
];

/** Which questionnaire key each service gets (from questionnaires-draft.json serviceKeys). */
export const SERVICE_ALIASES_REQUIRED = [
  "phone-consultation",
  "sick-certificate",
  "heart-screening",
  "diabetes-check",
  "smear-test",
  "mole-check",
  "blood-collection",
  "driving-medical",
] as const;

export const FAQS: [string, string][] = [
  [
    "Do you accept medical cards?",
    "Medical card and GP visit card holders are welcome. Please phone the clinic before booking so we can confirm the correct fee and arrangements. You are never charged online when you tell us you have a medical card.",
  ],
  [
    "What if I need a specialist referral?",
    "If you need to see a specialist, the doctor will arrange a referral for you during your consultation.",
  ],
  [
    "How much does a consultation cost?",
    "A GP consultation is €65. Every service shows its price before you book, with no hidden costs.",
  ],
  [
    "Are you open in the evenings?",
    "Yes. We run Friday and Saturday evening clinics until 10pm. Other days are subject to appointment availability, so check the booking page for free times.",
  ],
  [
    "Do you offer phone consultations?",
    "Yes. Phone consultations are available for suitable concerns at €50.",
  ],
  [
    "How long will my appointment take?",
    "Most consultations take 15 to 20 minutes. Screenings and some services are longer, and the length is shown when you book.",
  ],
  [
    "What should I bring to my first appointment?",
    "Please arrive 5 to 10 minutes early with photo ID, your medical card and PPS number if you have one, a list of your medications, and any letters or previous results.",
  ],
  [
    "Can I change or cancel my appointment?",
    "Yes, free of charge up to 24 hours before, using the link in your confirmation email. Inside 24 hours please phone the clinic.",
  ],
  [
    "Is this an emergency service?",
    "No. If you have severe chest pain, severe difficulty breathing, signs of a stroke, uncontrolled bleeding or any life-threatening symptoms, call 112 or 999 or go to your nearest Emergency Department.",
  ],
  [
    "Is my health information private?",
    "Yes. Your answers are stored encrypted, seen only by the clinical team treating you, and never sent by email.",
  ],
];
