# 7. Pending work, risks and next steps (27 Dec 2026)

## In progress now

- [ ] Owner is testing the Android APK on a real phone; fix whatever comes back.
- [ ] Client has been sent the app message; wait for feedback.

## Development work we can do without the client

1. **Bring `main` up to date** with the 4 demo commits (app API, checklist improvements,
   details check, stray-files cleanup). Keep main's `vercel.json` and demo guard. CI must pass.
2. **Re-run the full e2e suite** on the demo branch (the last full run had one test bug,
   since fixed).
3. **Phone number:** replace the hard-coded 051 876531 in `src/app/book/page.tsx` and
   `src/app/error.tsx` with the clinic phone from settings, once the Dublin number is known.
4. **Bot protection** on hold, submit and contact (Vercel BotID or Turnstile) before real
   patients book.
5. **Mobile app:** release signing, App Bundle, iOS build when a Mac is available.
6. Optional: move the public CSP from `'unsafe-inline'` to nonces on all pages.

## Waiting on the owner

- Create the **live Vercel project** from the repo (`docs/LIVE-SETUP.md`); needs the owner's
  Vercel account. Decide Neon (current) or Supabase for the live database.
- Decide whether `mobile-app` should be merged into the demo branch / `main` or stay separate.
- Consider making the main GitHub repo **private** (it is public; no secrets are in it, but
  client business details are).

## Waiting on the clinic

- Final Dublin **address and Eircode**, phone numbers, email, opening hours, launch date.
- **Doctors and consultants:** names, specialty, Medical Council numbers (Specialist Division
  for consultants), photos, short bios, how patients reach each one (clinic, referral, video).
- Fees and booking method for specialist and video appointments.
- **Tagline** choice (A or B; the site shows B today) and the name to use (Royal Medics vs Royal Medical Clinic).
- Homepage **film** and real photos (brief in `BRAND-BRIEF.md`).
- **Pippo:** confirm with Clanwilliam that Pippo booking (and payments) are on for the
  practice. Until then keep `BOOKING_ROUTES=web` on the live site.
- **Diary clash:** Pippo bookings go into Socrates, website bookings into our database. Agree
  separate website sessions (e.g. set hours in Admin → Hours that are blocked in Socrates) or
  a daily copy into Socrates by reception.
- **Accounts in the clinic's name:** domain, Stripe, email sending (Resend with SPF/DKIM/
  DMARC, or Gmail SMTP), Google Maps and Places keys, Vercel Pro, Google Play and Apple
  developer accounts.
- **Clinical and legal:** a doctor approves each questionnaire in the admin; solicitor review
  of privacy, terms, cookies and cancellation pages; DPIA and processor agreements; retention
  periods.

## Launch checklist (short)

1. Live project created, `SITE_NOINDEX` on, owner signed in with 2FA.
2. Real content entered in the admin (address, hours, doctors, prices, questionnaires
   approved).
3. Email sending on; test email from Admin → Dashboard.
4. Stripe on (or pay at the clinic only), webhook set.
5. Soft launch with staff bookings; check diary process with Socrates.
6. Remove `SITE_NOINDEX`, connect the domain, Vercel Pro.
7. App release build pointed at the live domain; store submissions.
