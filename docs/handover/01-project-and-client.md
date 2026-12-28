# 1. Project, client and brand direction

## The clinic

- Name on the logo: **Royal Medics**. The client also writes "Royal Medical Clinic". Which
  one to use on the site is still to be confirmed (both appear today; the logo wins).
- Location: **Dublin**. The exact address is not final yet. The site shows "Dublin" and
  "Clinic address to be confirmed", and hides the map and directions until an Eircode is
  entered in Admin → Settings. (Earlier drafts said Waterford; an old flyer said Stepaside.
  Both are out of date.)
- Team: Dr Khalid Siddig is **one of several doctors**. The site presents a multidisciplinary
  team, not a single-doctor practice.
- Phones on the site: 051 876531 and 051 844138 (from the seed, `prisma/seed/run.ts`). 051 is
  a Waterford area code, so these are probably out of date for Dublin: ask the clinic. The
  number is also written directly in `src/app/book/page.tsx` (noscript) and
  `src/app/error.tsx`; change those too.
- Diary system at the clinic: **Socrates** (Clanwilliam). Patients of Socrates practices can
  book through **Pippo** (pippo.ie).

## What the client wants (summary of his messages, Dec 2026)

1. **Not "just another GP".** The homepage must show straight away:
   - comprehensive primary care;
   - access to experienced consultants in several specialties (Cardiology, Diabetes and
     Endocrinology, Women's Health, Orthopaedics, Dermatology, more);
   - different expertise together under one roof.
2. **Tone:** premium, professional, trustworthy, expert, warm. Modern and elegant. The
   Apple-style glass look was a starting point, but the clinic needs its own personality.
3. **Video consultations:** an important extra service, "where clinically appropriate". The
   main identity stays specialist expertise.
4. **Homepage film:** a short professional film of the clinic, doctors and approach (not
   shot yet; the site uses a placeholder and stock photos).
5. **Tagline options** (partners to choose):
   - A. "Expert care. Specialist minds. One destination."
   - B. "Consultant-led care. Closer to you." (only if consultants really lead the care)
   - The live homepage currently shows **B** (hard-coded in `src/app/(site)/(home)/page.tsx`).
     Confirm with the partners that "consultant-led" is literally true before launch, or switch to A.
6. **Prices:** benchmarked against established Dublin clinics; competitive but premium.
   The client sent a price comparison spreadsheet and a 24-source research PDF; those prices
   are applied (see `prisma/seed/dublin-update.ts` and `src/content/packages.ts`).
7. **Compliance:** everything must follow Irish law and Medical Council advertising rules.
   Only call someone a consultant/specialist if they are on the Specialist Division of the
   register; no invented reviews or claims.
8. These are suggestions for the partners to discuss together, not final decisions. Do not
   publish location, opening hours or launch date until he confirms them.

Full brief, film shot list and ready-made prompts: `BRAND-BRIEF.md`.

## Design decisions taken

- Four homepage concepts were shown; the owner chose **"Sanctuary"** (calm, premium, serif
  headlines, navy/crimson/silver from the crest) and it is applied site-wide
  (`src/styles/sanctuary.css`).
- Colours match the logo: navy `#17335B`, crimson `#9B1C2B` (actions only), silver hairlines.
- Approved motion: scroll-path animations, gentle 3D scroll sections, button and page motion,
  colour overlays. Kept light for speed; respects reduced-motion.
- **Health packages** have their own hub page and per-package pages; the packages carousel
  is on the homepage.
- **Two booking routes** (when `BOOKING_ROUTES=both`): "Already a patient? Book with Pippo"
  or "New patient / private service? Book on our website". On `main` the chooser is off by
  default (website only) until the clinic confirms Pippo is switched on for them.

## Payments

- Pippo cannot take payments for the website; it is a separate booking channel inside
  Socrates. Website payments use **Stripe Checkout** (cards, Apple Pay, Google Pay) once the
  clinic has a Stripe account. Until then: demo = simulated payment; live free stack = pay at
  the clinic.

## What the client still owes us

See `07-pending-and-next-steps.md` → "Waiting on the clinic".
