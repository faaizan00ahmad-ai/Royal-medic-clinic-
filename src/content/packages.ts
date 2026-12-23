import type { PhotoKey } from "@/lib/photos";

/**
 * Health check packages, heart tests, screening and treatments (client's list, Dec 2026).
 *
 * Written in Royal Medics' own words. The source text the client shared was another clinic's
 * website copy; it was rewritten, and claims that Irish rules do not allow were removed
 * (prescription-only medicine brand names, disease-treatment claims for vitamin therapy,
 * fear-based wording). Prices and durations are the client's. Items marked `confirm` in
 * docs/dev-notes.md need the clinic's sign-off before launch.
 */

export type GroupKey = "checks" | "screening" | "heart" | "skin" | "sexual" | "injuries" | "iv";

export interface PackageGroup {
  key: GroupKey;
  name: string;
  blurb: string;
  photo: PhotoKey;
}

export interface Pkg {
  slug: string;
  group: GroupKey;
  name: string;
  /** Photo for this package's page when the group photo does not fit its message. */
  photo?: PhotoKey;
  /** One line under the name. */
  tagline: string;
  duration: string;
  /** Display price, e.g. "€200" or "From €150". */
  price: string;
  /** Extra price options (e.g. dose strengths). */
  variants?: { label: string; price: string }[];
  /** Short card text (hub, home, related). */
  summary: string;
  /** Opening paragraph(s) on the package page. */
  intro: string[];
  whoFor: string[];
  /** "What's included" lists, each with an optional heading. */
  included: { title?: string; items: string[] }[];
  /** Short ordered steps of the visit. */
  steps: { t: string; d: string }[];
  results?: string;
  prepare?: string[];
  addOns?: { label: string; price: string }[];
  /** Honest limits and safety notes. */
  notes?: string[];
  faqs?: { q: string; a: string }[];
  /** Tier badge for health checks. */
  tier?: "Basic" | "Classic" | "Gold";
  popular?: boolean;
  related?: string[];
}

export const GROUPS: PackageGroup[] = [
  {
    key: "checks",
    name: "Health check packages",
    blurb: "A full picture of your health in one visit, with results explained by a doctor.",
    photo: "bloodPressure",
  },
  {
    key: "screening",
    name: "Women's and men's screening",
    blurb: "Thorough, confidential screening designed around women's and men's health.",
    photo: "womanConsult",
  },
  {
    key: "heart",
    name: "Heart tests",
    blurb: "Specialist cardiac tests, carried out and explained under one roof.",
    photo: "heartListen",
  },
  {
    key: "skin",
    name: "Skin assessment",
    blurb: "Fast-track assessment of skin concerns, with a consultant dermatologist's report.",
    photo: "skinCheck",
  },
  {
    key: "sexual",
    name: "Sexual health",
    blurb: "Confidential testing, examination and treatment, without the wait.",
    photo: "privateTalk",
  },
  {
    key: "injuries",
    name: "Minor injuries",
    blurb: "Prompt care for sprains, cuts, burns and sports injuries.",
    photo: "bandage",
  },
  {
    key: "iv",
    name: "IV and vitamin therapy",
    blurb: "Doctor-led infusions and injections, always after a medical assessment.",
    photo: "infusion",
  },
];

const RESULTS_REVIEW =
  "Your doctor goes through every result with you, explains what it means in plain language and agrees a personal plan. If anything needs further tests or specialist care, we arrange the next step.";

const IV_STEPS = [
  {
    t: "Medical assessment",
    d: "A doctor reviews your health, medicines and allergies and checks this treatment is right for you.",
  },
  {
    t: "Comfortable treatment",
    d: "You relax in a private, comfortable chair while the treatment is given and monitored.",
  },
  { t: "Aftercare", d: "We check you are well before you leave and tell you what to expect afterwards." },
];

const IV_NOTES = [
  "Every treatment starts with a doctor's assessment. If it is not right for you, we will say so and suggest an alternative.",
  "IV and vitamin therapy does not replace a balanced diet, and most people get the vitamins they need from food.",
  "Not suitable for everyone, for example in some heart or kidney conditions or in pregnancy. Your doctor will advise.",
];

export const PACKAGES: Pkg[] = [
  // ───────────── Health check packages ─────────────
  {
    slug: "basic-health-check",
    group: "checks",
    tier: "Basic",
    name: "Basic Health Check",
    tagline: "The essential check-up, with time to talk.",
    duration: "30 minutes",
    price: "€199",
    summary: "Blood pressure, BMI, essential blood tests and a full physical examination.",
    intro: [
      "A straightforward way to understand where your health stands today. In 30 minutes we check the essentials, take your blood tests and examine you thoroughly.",
      "When your results are back, a doctor reviews them with you and gives clear, personal recommendations.",
    ],
    whoFor: [
      "Adults who have not had a check-up in a while",
      "Anyone who wants peace of mind about their general health",
      "A starting point before a more detailed package",
    ],
    included: [
      {
        items: [
          "Blood pressure",
          "Height and weight",
          "Body mass index (BMI)",
          "Essential blood tests",
          "Comprehensive physical examination",
          "Results review with a doctor and personal recommendations",
          "Referral to a specialist if further evaluation is needed",
        ],
      },
    ],
    steps: [
      { t: "Check-up", d: "Measurements, blood tests and a full physical examination." },
      { t: "Results", d: "Your blood results are reviewed by a doctor." },
      { t: "Your plan", d: "We explain your results and agree clear next steps." },
    ],
    results: RESULTS_REVIEW,
    prepare: [
      "Fasting for 8 to 12 hours may be needed for some blood tests. We will tell you when you book.",
      "Bring a list of your medicines and any previous results.",
    ],
    related: ["classic-health-check", "gold-health-check"],
  },
  {
    slug: "classic-health-check",
    photo: "reassure",
    group: "checks",
    tier: "Classic",
    popular: true,
    name: "Classic Health Check",
    tagline: "A more complete picture of your health.",
    duration: "45 minutes",
    price: "€299",
    summary: "Everything in Basic, plus kidney, liver, thyroid, bone, vitamin and hormone tests.",
    intro: [
      "Everything in the Basic Health Check, with a wider range of blood tests that look at how your kidneys, liver, thyroid and bones are working, along with key vitamins and hormones.",
      "The result is a more comprehensive picture of your health, explained by a doctor with personal recommendations.",
    ],
    whoFor: [
      "Adults who want a thorough annual check",
      "Anyone feeling tired or run down without a clear reason",
      "People with a family history they want to keep an eye on",
    ],
    included: [
      {
        title: "Everything in Basic",
        items: ["Blood pressure, height, weight and BMI", "Physical examination"],
      },
      {
        title: "Plus these blood tests",
        items: [
          "Kidney function (urea and electrolytes)",
          "Liver function",
          "Thyroid function",
          "Bone profile",
          "Vitamin levels",
          "Hormone tests",
        ],
      },
    ],
    steps: [
      { t: "Check-up", d: "Measurements, a full examination and your blood tests." },
      { t: "Results", d: "Every result is reviewed by a doctor." },
      { t: "Your plan", d: "Clear explanations, recommendations and any referrals." },
    ],
    results: RESULTS_REVIEW,
    prepare: [
      "Fasting for 8 to 12 hours is usually needed. Water is fine, and take your usual medicines unless told otherwise.",
      "Bring a list of your medicines and any previous results.",
    ],
    related: ["basic-health-check", "gold-health-check"],
  },
  {
    slug: "gold-health-check",
    photo: "manConsult",
    group: "checks",
    tier: "Gold",
    name: "Gold Health Check",
    tagline: "Our most thorough health assessment.",
    duration: "45 minutes",
    price: "€449",
    summary: "Everything in Basic and Classic, plus 24-hour blood pressure monitoring.",
    intro: [
      "Our most complete health check. It includes everything in the Basic and Classic packages, together with 24-hour blood pressure monitoring for a true picture of your blood pressure through a normal day and night.",
      "Recommended for anyone who wants a thorough evaluation of their overall health.",
    ],
    whoFor: [
      "Adults who want the most complete check we offer",
      "People with borderline or high blood pressure readings",
      "Busy professionals who want everything done in one place",
    ],
    included: [
      {
        title: "Everything in Basic and Classic",
        items: [
          "Blood pressure, height, weight and BMI",
          "Physical examination",
          "Kidney, liver, thyroid and bone blood tests",
          "Vitamin and hormone tests",
        ],
      },
      {
        title: "Plus",
        items: ["24-hour blood pressure monitoring", "Extended results review with a doctor"],
      },
    ],
    steps: [
      { t: "Check-up", d: "Examination, blood tests and fitting of your blood pressure monitor." },
      { t: "24 hours at home", d: "Go about your normal day; the monitor records automatically." },
      { t: "Your plan", d: "A doctor reviews everything with you and agrees next steps." },
    ],
    results: RESULTS_REVIEW,
    prepare: [
      "Fasting for 8 to 12 hours is usually needed for the blood tests.",
      "Wear a loose, short-sleeved top so the blood pressure cuff fits comfortably.",
      "You will return the monitor the next day.",
    ],
    related: ["classic-health-check", "24-hour-blood-pressure-monitor"],
  },

  // ───────────── Women's and men's screening ─────────────
  {
    slug: "female-health-screening",
    group: "screening",
    name: "Female Health Screening",
    tagline: "Comprehensive screening for women of every age.",
    duration: "1 hour",
    price: "€299",
    summary: "A full medical, a detailed blood panel including hormones, and personal advice.",
    intro: [
      "A thorough, unhurried health screen designed around women's health. We look at your history, lifestyle and symptoms, examine you, and run a detailed panel of blood tests including a full hormone profile.",
      "Once your results are reviewed, your doctor gives personal advice, including on menopause care (HRT) or contraception where appropriate.",
    ],
    whoFor: [
      "Women who want a complete picture of their health",
      "Women with symptoms such as tiredness, low mood or changes around menopause",
      "Anyone considering HRT or reviewing contraception",
    ],
    included: [
      {
        title: "Consultation and examination",
        items: [
          "Complete medical examination",
          "Detailed medical and family history",
          "Review of current symptoms and medicines",
          "Lifestyle review",
          "Physical examination",
        ],
      },
      {
        title: "Blood and urine tests",
        items: [
          "Full blood count",
          "Kidney and liver function",
          "Cholesterol (lipid profile)",
          "Diabetes screening",
          "Bone profile (calcium, magnesium)",
          "Vitamin B12 and folate",
          "Vitamin D",
          "Iron and ferritin",
          "Full hormone profile",
          "Urinalysis",
        ],
      },
    ],
    steps: [
      { t: "Consultation", d: "History, lifestyle and an examination with a doctor." },
      { t: "Tests", d: "Blood and urine samples taken in the clinic." },
      { t: "Your plan", d: "Results explained, with advice and prescriptions if needed." },
    ],
    results: RESULTS_REVIEW,
    addOns: [{ label: "STI screening", price: "€105" }],
    prepare: [
      "Fasting for 8 to 12 hours is usually needed for some blood tests.",
      "Bring a list of your medicines.",
    ],
    notes: [
      "This screen does not replace national screening. Keep up with CervicalCheck and BreastCheck if you are eligible.",
    ],
    related: ["male-health-screening", "classic-health-check", "sti-screening"],
  },
  {
    slug: "male-health-screening",
    photo: "manConsult",
    group: "screening",
    name: "Male Health Screening",
    tagline: "Confidential, thorough screening for men of every age.",
    duration: "1 hour",
    price: "€299",
    summary: "Examination, a full blood panel including PSA, and a confidential conversation.",
    intro: [
      "Many men put off talking about their health. This screen gives you a confidential, supportive space to discuss any concern and a thorough check from head to toe.",
      "We cover heart, lungs and general health, prostate and testicular health, and run a full blood panel. Your doctor then explains your results and agrees a plan with you.",
    ],
    whoFor: [
      "Men who want a complete health check",
      "Concerns about libido or erectile difficulties",
      "Questions about prostate or testicular health",
    ],
    included: [
      {
        title: "Consultation and examination",
        items: [
          "Blood pressure and BMI",
          "Heart and lung examination",
          "Prostate and testicular examination, where appropriate",
          "Confidential discussion of any concerns",
        ],
      },
      {
        title: "Blood tests",
        items: [
          "Full blood count",
          "Bone profile",
          "Liver and kidney function",
          "Fasting cholesterol and triglycerides",
          "Fasting blood sugar (diabetes)",
          "Thyroid function",
          "Vitamin B12, folate and vitamin D",
          "Iron and ferritin",
          "Prostate-specific antigen (PSA)",
        ],
      },
      {
        title: "If needed",
        items: [
          "Urine tests for diabetes, infection and kidney health",
          "Nutrition advice",
          "Prescriptions or referrals",
        ],
      },
    ],
    steps: [
      { t: "Consultation", d: "A confidential conversation and examination." },
      { t: "Tests", d: "Blood and urine samples taken in the clinic." },
      { t: "Your plan", d: "Results explained, with treatment or referral if needed." },
    ],
    results: RESULTS_REVIEW,
    addOns: [{ label: "STI screening", price: "€95" }],
    prepare: [
      "Fasting for 8 to 12 hours is needed for the cholesterol and sugar tests.",
      "Bring a list of your medicines.",
    ],
    notes: [
      "PSA testing has benefits and limits. Your doctor will talk them through with you before the test.",
    ],
    related: ["female-health-screening", "gold-health-check", "sti-screening"],
  },

  // ───────────── Heart tests ─────────────
  {
    slug: "echocardiogram",
    photo: "cardioTest",
    group: "heart",
    name: "Echocardiogram",
    tagline: "A clear view of your heart's structure and function.",
    duration: "Procedure and results",
    price: "€250",
    summary: "A painless ultrasound scan of the heart, including the written report and your results.",
    intro: [
      "An echocardiogram (cardiac ultrasound) uses sound waves to create moving pictures of your heart. It shows the heart's chambers and valves and how well it is pumping, without needles or radiation.",
      "It can find conditions such as valve problems, an enlarged heart or reduced pumping, sometimes before they cause symptoms, so that care can start early.",
    ],
    whoFor: [
      "People with a heart murmur, breathlessness or swollen ankles",
      "A family history of heart conditions",
      "Monitoring a known heart condition",
      "Anyone who wants reassurance about their heart health",
    ],
    included: [
      {
        items: [
          "Echocardiogram (cardiac ultrasound)",
          "Written report",
          "Results explained, with next steps if anything needs attention",
        ],
      },
    ],
    steps: [
      { t: "The scan", d: "You lie on a couch while a probe with gel is moved over your chest." },
      { t: "The report", d: "The images are analysed and reported." },
      { t: "Your results", d: "We explain the findings and arrange any follow-up." },
    ],
    prepare: [
      "No special preparation. Wear a top that is easy to remove.",
      "Bring a list of your medicines.",
    ],
    faqs: [
      {
        q: "Does it hurt?",
        a: "No. It is painless. The gel can feel cool and the probe is pressed gently on your chest.",
      },
      {
        q: "Is there any radiation?",
        a: "No. An echocardiogram uses ultrasound, the same technology used in pregnancy scans.",
      },
    ],
    notes: [
      "The price includes the scan and the written report. A consultant cardiology consultation is separate (€230), or choose Consultant Cardiology + ECG + Echo (from €450).",
    ],
    related: ["24-hour-blood-pressure-monitor", "gold-health-check"],
  },
  {
    slug: "24-hour-blood-pressure-monitor",
    photo: "bpCheck",
    group: "heart",
    name: "24-Hour Blood Pressure Monitor",
    tagline: "Your true blood pressure, through a normal day and night.",
    duration: "Worn for 24 hours",
    price: "€100",
    summary: "Continuous monitoring to see how your blood pressure changes through the day.",
    intro: [
      "A single reading in a clinic does not always tell the whole story. A small monitor and cuff record your blood pressure automatically over 24 hours while you go about your normal day, including while you sleep.",
      "It helps confirm or rule out high blood pressure, spot readings that are only high in the clinic, and check how well treatment is working.",
    ],
    whoFor: [
      "Borderline or high readings at the GP or pharmacy",
      "Checking how well blood pressure medicine is working",
      "Symptoms such as dizziness or headaches",
    ],
    included: [
      {
        items: [
          "Fitting of the monitor and clear instructions",
          "24 hours of automatic readings",
          "Analysis of day and night patterns",
          "Results explained by a doctor",
        ],
      },
    ],
    steps: [
      { t: "Fitting", d: "We fit the cuff and monitor and show you how it works." },
      { t: "24 hours", d: "Carry on as normal; the cuff inflates every 20 to 30 minutes." },
      { t: "Results", d: "Return the monitor the next day; we review the readings with you." },
    ],
    prepare: [
      "Wear a loose, short-sleeved top.",
      "Plan to return the monitor at the same time the following day.",
      "Avoid showering or swimming while wearing it.",
    ],
    related: ["echocardiogram", "gold-health-check"],
  },

  // ───────────── Skin ─────────────
  {
    slug: "skin-assessment",
    group: "skin",
    name: "DisDerm Skin Assessment",
    tagline: "Specialist-led skin care, without the long wait.",
    duration: "45 minutes",
    price: "€350",
    summary:
      "Fast-track dermatology consultation: a consultant dermatologist's report and treatment plan within 24 to 48 hours.",
    intro: [
      "Struggling with a skin concern? Skip the long wait for a public or private dermatology referral. You are seen in the clinic by a doctor trained in dermoscopy, who takes high-quality images of your skin.",
      "A consultant dermatologist then reviews your case and images and provides a full report and personal treatment plan, usually within 24 to 48 hours.",
    ],
    whoFor: [
      "A changing or new mole or skin lesion",
      "Rashes, eczema, psoriasis or acne that is not settling",
      "Anyone who wants a specialist opinion quickly",
    ],
    included: [
      {
        items: [
          "In-clinic consultation with a doctor trained in dermoscopy and DisDerm",
          "Full medical review, including personal, social and family history",
          "High-quality dermoscopic photography (polarised and non-polarised)",
          "Consultant dermatologist review, with remote diagnosis and expert opinion",
          "Written report and personal treatment plan",
          "Prescriptions where clinically appropriate",
        ],
      },
    ],
    steps: [
      { t: "Consultation", d: "History, examination and specialist imaging of your skin." },
      { t: "Specialist review", d: "A consultant dermatologist reviews your case and images." },
      { t: "Report and plan", d: "Your report and treatment plan, usually within 24 to 48 hours." },
    ],
    prepare: [
      "Avoid make-up, fake tan or creams on the area for the day of your visit.",
      "Bring a list of your medicines.",
    ],
    related: ["female-health-screening", "male-health-screening"],
  },

  // ───────────── Sexual health ─────────────
  {
    slug: "sti-screening",
    group: "sexual",
    name: "STD/STI Clinic",
    tagline: "Full STI screening, with prompt examination and treatment and no waiting time.",
    duration: "45 minutes",
    price: "€180",
    summary: "Blood tests and swabs, examination if needed, and prompt treatment.",
    intro: [
      "A full, confidential sexual health screen with blood tests and swabs. If you have symptoms, a doctor examines you and, where needed, starts treatment without delay.",
      "Prescriptions are included where needed, and your results are handled with complete confidentiality.",
    ],
    whoFor: [
      "A new partner or a routine check",
      "Symptoms you are worried about",
      "Anyone who wants fast, discreet testing",
    ],
    included: [
      {
        items: [
          "Confidential consultation",
          "Blood tests and swab tests for common STIs",
          "Examination if needed",
          "Treatment and prescriptions where needed",
          "Results and follow-up advice",
        ],
      },
    ],
    steps: [
      { t: "Consultation", d: "A private, non-judgemental conversation with a doctor." },
      { t: "Tests", d: "Blood tests and swabs; examination if you have symptoms." },
      { t: "Results and treatment", d: "Results shared confidentially, with treatment if needed." },
    ],
    notes: ["Some infections take time to show on tests. Your doctor will advise on the best time to test."],
    related: ["female-health-screening", "male-health-screening"],
  },

  // ───────────── Minor injuries ─────────────
  {
    slug: "minor-injuries",
    group: "injuries",
    name: "Minor Injuries",
    tagline: "Quick, expert care, without the long wait in A&E.",
    duration: "30 minutes",
    price: "From €150",
    summary: "Sprains, cuts, burns, foreign bodies and sports injuries, for adults and children.",
    intro: [
      "If you or your child have a minor injury, our doctors can assess and treat you promptly, so you can avoid a long wait in the emergency department.",
      "Where needed, we provide boots, braces or splints (charged separately) and a referral letter if you need further care.",
    ],
    whoFor: ["Adults and children with a minor injury", "Sports injuries", "Cuts, burns and small wounds"],
    included: [
      {
        title: "We treat",
        items: [
          "Sprains and soft tissue injuries",
          "Bruises, wounds and cuts",
          "Wounds needing stitches or glue",
          "Foreign bodies in the eye or ear",
          "Minor eye injuries",
          "Wound dressing",
          "Scalds and minor burns not needing hospital",
          "Sports injuries",
        ],
      },
    ],
    steps: [
      { t: "Assessment", d: "A doctor assesses the injury straight away." },
      { t: "Treatment", d: "Cleaning, stitches or glue, dressings or support as needed." },
      { t: "Aftercare", d: "Clear advice, and a referral letter if you need further care." },
    ],
    notes: [
      "We do not treat spinal or hip injuries, and we do not have X-ray facilities on site.",
      "Boots, braces and splints for a suspected fracture or sprain are charged separately.",
      "For serious injuries, heavy bleeding or head injuries with loss of consciousness, call 112 or 999.",
    ],
    related: ["basic-health-check"],
  },

  // ───────────── IV and vitamin therapy ─────────────
  {
    slug: "hydration-drip",
    group: "iv",
    name: "Hydration Drip",
    tagline: "Rehydrate when drinking is not enough.",
    duration: "1 hour",
    price: "€120",
    summary: "One litre of balanced electrolyte fluid, given under medical supervision.",
    intro: [
      "A one-litre drip of balanced fluid containing sodium, potassium, calcium, bicarbonate and chloride, similar to the body's own fluids.",
      "It can help when you are dehydrated and it is hard to drink enough, for example after a stomach bug or in hot weather.",
    ],
    whoFor: ["Mild dehydration where drinking enough is difficult", "Recovery after a short illness"],
    included: [
      {
        items: [
          "Medical assessment",
          "1,000 ml balanced electrolyte solution",
          "Monitoring during treatment",
        ],
      },
    ],
    steps: IV_STEPS,
    notes: [
      ...IV_NOTES,
      "Severe dehydration, confusion or being unable to keep fluids down needs urgent care: call 112 or 999.",
    ],
    related: ["vitamin-mineral-drip", "vitamin-c-drip"],
  },
  {
    slug: "vitamin-mineral-drip",
    group: "iv",
    name: "Vitamin and Mineral Drip",
    tagline: "B vitamins and vitamin C, given directly.",
    duration: "1 hour",
    price: "€170",
    summary: "A multivitamin drip with B vitamins and vitamin C.",
    intro: [
      "A drip containing a blend of B vitamins (B1, B2, B6), vitamin C and nicotinamide, given over about an hour while you relax.",
      "It may suit people whose diet or health makes it hard to get enough of these vitamins. Your doctor will advise whether it is right for you.",
    ],
    whoFor: [
      "Low vitamin levels on blood tests",
      "Recovery after illness",
      "People whose doctor recommends vitamin support",
    ],
    included: [{ items: ["Medical assessment", "Multivitamin infusion", "Monitoring during treatment"] }],
    steps: IV_STEPS,
    notes: IV_NOTES,
    related: ["vitamin-b-complex-infusion", "vitamin-c-drip"],
  },
  {
    slug: "vitamin-c-drip",
    group: "iv",
    name: "High-Dose Vitamin C Drip",
    tagline: "Vitamin C at higher doses, under medical supervision.",
    duration: "1 hour",
    price: "From €170",
    variants: [
      { label: "10 g vitamin C in 500 ml saline", price: "€170" },
      { label: "25 g vitamin C in 500 ml saline", price: "€250" },
      { label: "50 g vitamin C in 500 ml saline", price: "€320" },
    ],
    summary: "10 g, 25 g or 50 g of vitamin C, given over an hour by our doctors.",
    intro: [
      "Vitamin C plays a part in normal energy metabolism, the immune system, iron absorption and the formation of collagen for skin, cartilage and bones.",
      "This drip gives vitamin C directly into a vein over about an hour, supervised by a doctor. The dose is agreed with you after your assessment.",
    ],
    whoFor: ["Low vitamin C levels", "People whose doctor recommends vitamin C support"],
    included: [
      {
        items: ["Medical assessment", "Vitamin C infusion at the agreed dose", "Monitoring during treatment"],
      },
    ],
    steps: IV_STEPS,
    prepare: [
      "Before higher doses we check a blood test (G6PD) and your kidney function, for your safety.",
      "Eat normally and drink water before your appointment.",
    ],
    notes: IV_NOTES,
    related: ["vitamin-mineral-drip", "hydration-drip"],
  },
  {
    slug: "vitamin-b-complex-infusion",
    group: "iv",
    name: "Vitamin B Complex Infusion",
    tagline: "All eight B vitamins in one treatment.",
    duration: "1 hour",
    price: "€250",
    summary: "B1, B2, B3, B5, B6, biotin, folic acid and B12 in a single infusion.",
    intro: [
      "B vitamins help the body turn food into energy and support the nervous system, red blood cells, skin and hair.",
      "This infusion contains all eight B vitamins, including vitamin B12 (methylcobalamin) and folic acid. It may suit people with low levels or who find it hard to absorb B vitamins from food.",
    ],
    whoFor: ["Low B12 or folate on blood tests", "People whose doctor recommends B vitamin support"],
    included: [
      {
        items: [
          "Medical assessment",
          "Infusion of B1, B2, B3, B5, B6, B7 (biotin), B9 (folic acid) and B12",
          "Monitoring during treatment",
        ],
      },
    ],
    steps: IV_STEPS,
    notes: IV_NOTES,
    related: ["vitamin-mineral-drip", "adek-vitamin-injection"],
  },
  {
    slug: "nutrient-infusion",
    group: "iv",
    name: "Advanced Nutrient Infusion",
    tagline: "Amino acids, vitamins, minerals and antioxidants.",
    duration: "1 hour 30 minutes",
    price: "€450",
    summary: "A comprehensive blend of amino acids, vitamins, trace elements and antioxidants.",
    intro: [
      "Our most comprehensive infusion, combining amino acids, vitamins, trace elements and antioxidants such as glutathione.",
      "It is sometimes chosen during recovery after illness or a long period of stress. Your doctor will assess you first and explain what to expect.",
    ],
    whoFor: ["Recovery and convalescence", "People whose doctor recommends nutritional support"],
    included: [
      {
        items: [
          "Medical assessment",
          "Infusion of amino acids, vitamins, trace elements and antioxidants",
          "Monitoring during treatment",
        ],
      },
    ],
    steps: IV_STEPS,
    notes: IV_NOTES,
    related: ["vitamin-b-complex-infusion", "vitamin-c-drip"],
  },
  {
    slug: "adek-vitamin-injection",
    group: "iv",
    name: "Vitamin A, D, E and K Injection",
    tagline: "Fat-soluble vitamins, when absorption is the problem.",
    duration: "15 minutes",
    price: "€125",
    summary: "A monthly injection of vitamins A, D3, E and K.",
    intro: [
      "Vitamins A, D, E and K are absorbed with fat. Some conditions of the gut, liver or pancreas make this harder, and levels can fall.",
      "This injection gives all four vitamins at once. If it is right for you, your doctor will usually recommend it once a month and check your levels over time.",
    ],
    whoFor: [
      "Low levels of fat-soluble vitamins on blood tests",
      "Conditions that affect fat absorption, as advised by your doctor",
    ],
    included: [
      {
        items: [
          "Medical assessment",
          "Injection of vitamins A, D3, E and K",
          "Advice on your treatment schedule",
        ],
      },
    ],
    steps: [
      { t: "Assessment", d: "A doctor reviews your history and blood tests." },
      { t: "Injection", d: "A quick injection, taking about 15 minutes in total." },
      { t: "Follow-up", d: "We agree how often you need it and when to recheck your levels." },
    ],
    notes: [IV_NOTES[0]!, "Not suitable in pregnancy or for anyone planning a pregnancy."],
    related: ["vitamin-b-complex-infusion", "iron-infusion"],
  },
  {
    slug: "iron-infusion",
    group: "iv",
    name: "Iron Infusion",
    tagline: "Rebuild your iron stores quickly.",
    duration: "30 minutes treatment",
    price: "€250",
    summary: "Intravenous iron for confirmed iron deficiency, when tablets are not suitable.",
    intro: [
      "Low iron can leave you tired, breathless and pale. Iron tablets are usually the first step, but they do not suit everyone.",
      "An iron infusion delivers iron directly into a vein so your body can rebuild its stores quickly. Your doctor decides whether it is right for you and which treatment to use.",
    ],
    whoFor: [
      "Iron deficiency confirmed on blood tests",
      "People who cannot take or tolerate iron tablets",
      "When tablets have not worked",
      "When your doctor advises iron needs to be replaced quickly",
    ],
    included: [
      {
        items: [
          "Medical assessment and review of your blood tests",
          "Iron infusion",
          "Observation after the infusion",
          "Follow-up blood test advice",
        ],
      },
    ],
    steps: [
      { t: "Assessment", d: "A doctor confirms iron deficiency and checks the treatment is suitable." },
      { t: "Infusion", d: "The iron is given through a drip over about 30 minutes." },
      { t: "Observation", d: "We monitor you for a short time afterwards before you go home." },
    ],
    prepare: ["Recent blood tests showing low iron are needed. We can arrange these first."],
    notes: [
      "Iron infusion is a prescription treatment and is only given after a doctor's assessment.",
      "Allow extra time after your treatment for observation.",
    ],
    related: ["classic-health-check", "vitamin-b-complex-infusion"],
  },
];

export const pkg = (slug: string) => PACKAGES.find((p) => p.slug === slug);
export const groupOf = (key: GroupKey) => GROUPS.find((g) => g.key === key)!;
export const inGroup = (key: GroupKey) => PACKAGES.filter((p) => p.group === key);
export const TIERS = PACKAGES.filter((p) => p.tier);

/** Old prototype package pages now point at the closest new package. */
export const OLD_PACKAGE_REDIRECTS: Record<string, string> = {
  "mens-health-package": "/packages/male-health-screening",
  "heart-screening-package": "/packages/echocardiogram",
  "fatigue-package": "/packages/classic-health-check",
  "diabetes-check": "/packages/classic-health-check",
  "executive-health-check": "/packages/gold-health-check",
  "preventive-health-screening": "/packages",
};

/** Service pages that permanently redirect elsewhere (next.config.ts): never link to them directly. */
export const MOVED_SERVICES = new Set(["blood-collection"]);

/** Rows for the comparison table on the packages page. */
export const TIER_COMPARE: { label: string; basic: boolean; classic: boolean; gold: boolean }[] = [
  { label: "Blood pressure, height, weight and BMI", basic: true, classic: true, gold: true },
  { label: "Comprehensive physical examination", basic: true, classic: true, gold: true },
  { label: "Essential blood tests", basic: true, classic: true, gold: true },
  { label: "Results review with a doctor", basic: true, classic: true, gold: true },
  { label: "Kidney and liver function", basic: false, classic: true, gold: true },
  { label: "Thyroid function and bone profile", basic: false, classic: true, gold: true },
  { label: "Vitamin and hormone tests", basic: false, classic: true, gold: true },
  { label: "24-hour blood pressure monitoring", basic: false, classic: false, gold: true },
];
