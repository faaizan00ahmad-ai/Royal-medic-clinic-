# Royal Medics Clinic: website, online booking and clinic admin (Phase 1)

One Next.js 15 (App Router, TypeScript strict) application containing:

- the public website (Home, About, Services + `/services/<slug>`, Prices, FAQs, Contact, legal pages, `/evening-weekend-gp-waterford`),
- online booking (`/book`) with live availability, slot holds, patient registration, health questionnaires, consents and payment (Stripe Checkout or pay at clinic),
- patient self-service via emailed links (`/appointment/<token>`: view, add to calendar, change time, cancel),
- the clinic admin (`/admin`): diary, walk-ins, patients, clinician view + Socrates export, services and prices, doctors, hours, closures, questionnaire builder, website content, emails, staff, audit log, exports and privacy requests.

Architecture and decisions: `../docs/architecture.md`. Build notes, deviations and known gaps: `../docs/dev-notes.md`.

## Requirements

- Node 20.19+ and npm 10 (Windows, macOS or Linux). No Docker and no local Postgres needed.
- Production: any PostgreSQL (Supabase eu-west-1 recommended), Vercel (region `dub1`), Stripe, an email provider (Resend or SMTP such as Gmail).

## Local setup

```bash
cd website
npm install                 # also runs prisma generate
node scripts/gen-env.mjs    # creates .env.local with fresh random secrets (never committed)

# terminal 1: local Postgres (PGlite over TCP on 127.0.0.1:5433, shadow DB on 5434)
npm run db

# terminal 2
npm run db:setup            # prisma migrate deploy + generate + seed
npm run dev                 # http://localhost:3000 (or `npm run dev -- -p 3100` and set APP_URL to match)
```

Reset local data: stop `npm run db`, then `npm run db:wipe`, `npm run db`, `npm run db:setup`.

`npx prisma dev` does not work on Node 20 (it needs Node 22's `node:sqlite`), which is why PGlite is used.

### Signing in to the admin locally

Open `<APP_URL>/admin/login` (e.g. http://localhost:3000/admin/login). The seeded owner signs in with the email **or** username and the password set in `SEED_OWNER_EMAIL` / `SEED_OWNER_USERNAME` / `SEED_OWNER_PASSWORD` in `.env.local`. Re-running `npm run db:seed` re-applies those values to the existing owner.

For quick local testing `.env.local` may set `DEV_SKIP_2FA=true` and `DEV_ALLOW_WEAK_PASSWORDS=true`. They are ignored outside development, a red "DEV MODE" banner shows in the admin while they are active, and the app refuses to start in production if either is set. Without `DEV_SKIP_2FA`, staff set up an authenticator app (TOTP) at first sign-in and receive 10 one-time recovery codes.

### Running without third-party keys

| Missing key                            | What happens locally                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STRIPE_SECRET_KEY`                    | Mock payments: "Pay online" opens `/book/mock-checkout/<id>` with Pay (test) / Cancel. A TEST MODE banner is shown.                                           |
| `RESEND_API_KEY` and `SMTP_*`          | Emails are not sent; each one is stored in the MessageLog with its text (Admin → Emails → Email log). Invite/reset links are also shown on screen (dev only). |
| `SUPABASE_URL` / `SUPABASE_SECRET_KEY` | Encrypted patient uploads are stored under `./.storage`.                                                                                                      |
| `GOOGLE_MAPS_EMBED_KEY`                | Contact page shows the address and a directions link instead of the map.                                                                                      |
| `GOOGLE_PLACES_API_KEY`                | Reviews block shows "Read our reviews on Google" instead of live reviews.                                                                                     |
| `NEXT_PUBLIC_GA4_ID`                   | Google Analytics never loads (it only ever loads after cookie consent, and never on booking/admin pages).                                                     |

Questionnaires imported from `docs/questionnaires-draft.json` are **not clinically approved**. Locally `DEV_SHOW_UNAPPROVED_QUESTIONNAIRES=true` shows them in booking. In production a doctor approves each version in Admin → Questionnaires before patients see it.

## Environment variables

See `.env.example` (placeholders only). Key groups:

- **App/DB**: `APP_URL`, `DATABASE_URL` (pooled, port 6543 with `?pgbouncer=true&connection_limit=1` on Supabase), `DIRECT_URL` (port 5432, migrations).
- **Secrets** (≥32 random bytes each in production): `DATA_ENCRYPTION_KEYS` (`k1:<base64 32 bytes>`; first key encrypts, others decrypt for rotation; ids starting `dev` are refused in production), `TOKEN_HMAC_SECRET`, `MANAGE_TOKEN_SECRET`, `SESSION_SECRET`, `IP_HASH_SALT`, `CRON_SECRET`. **Losing `DATA_ENCRYPTION_KEYS` means losing questionnaire answers and uploads: keep two sealed copies.**
- **Stripe**: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
- **Email**: `RESEND_API_KEY` **or** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` (all-or-nothing), plus `EMAIL_FROM`, `CLINIC_NOTIFY_EMAIL`.
- **Supabase Storage** (server-side only, nothing in the browser talks to Supabase): `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLIC_BUCKET`, `SUPABASE_PRIVATE_BUCKET`.
- **Google**: `NEXT_PUBLIC_GA4_ID`, `GOOGLE_MAPS_EMBED_KEY` (browser key, referrer-restricted), `GOOGLE_PLACES_API_KEY` (server key), `GOOGLE_PLACE_ID`.

`src/server/infra/env.ts` validates all of this at boot (`src/instrumentation.ts`) whenever `NODE_ENV=production` on a real host (any host except an `APP_URL` on localhost, which is how local e2e runs use `next start`) or `VERCEL_ENV=production`, and refuses an incomplete or unsafe configuration: missing keys, weak or `dev` secrets, `DEV_*` flags or `E2E`.

Health check for uptime monitoring: `GET /api/health` (database ping, no secrets). Optional error reporting: set `SENTRY_DSN` (EU region); only redacted error names/messages and routes are sent.

### Sending email with Gmail (SMTP)

1. In the Google account that will send the email, turn on **2-Step Verification** (myaccount.google.com/security).
2. Create an **App Password** at **myaccount.google.com/apppasswords** (choose a name such as "Royal Medics website"). Copy the 16-character password.
3. In `.env.local` (or Vercel env vars): `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=<the Gmail address>`, `SMTP_PASS=<the App Password>`.
4. `EMAIL_FROM` must be the same address as `SMTP_USER`, or an alias verified under Gmail → Settings → Accounts → "Send mail as"; otherwise Gmail rewrites or rejects it.
5. Restart the app and use **Admin → Dashboard → Send test email** to confirm. Failures (for example a wrong App Password) appear in Admin → Emails → Email log without exposing credentials.

Gmail limits sending (about 500 messages/day for a personal account). The transport is pooled with at most 2 connections and 3 messages per second. For higher volume use Resend (EU region) with the clinic's own domain (SPF/DKIM/DMARC).

## Scripts

| Script                                                                 | Purpose                                                                                                                                                                                               |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                                          | Development server                                                                                                                                                                                    |
| `npm run db`                                                           | Local PGlite Postgres (keep running)                                                                                                                                                                  |
| `npm run db:setup` / `db:deploy` / `db:seed` / `db:wipe` / `db:studio` | Database helpers                                                                                                                                                                                      |
| `npm run typecheck` / `lint` / `format`                                | Quality checks                                                                                                                                                                                        |
| `npm test`                                                             | Unit tests (Vitest): availability engine incl. DST, questionnaire logic, crypto, tokens, permissions, env guards, email provider                                                                      |
| `npm run test:int`                                                     | Integration tests against an in-memory PGlite (or `INTEGRATION_DATABASE_URL`): hold concurrency, booking submit, payments, refunds, patient matching, device tokens, staff auth + TOTP, audit trigger |
| `npm run test:e2e`                                                     | Playwright: full booking journeys (targets `E2E_BASE_URL`, else `APP_URL` from `.env.local`, reusing a running server; otherwise starts `next start` on that port)                                    |
| `npm run build` / `start`                                              | Production build and server                                                                                                                                                                           |

## Deployment (Vercel + Supabase)

1. Create the Supabase project in **eu-west-1**; create buckets `media` (public) and `patient-uploads` (private).
2. Create the Vercel project from this folder (`website/`), region `dub1` (in `vercel.json`, together with the two cron jobs). Add all production env vars; set `CRON_SECRET` so Vercel Cron authenticates.
3. Run migrations from CI or a trusted machine: `DIRECT_URL=… npx prisma migrate deploy`, then `npm run db:seed` with production-safe values (`SEED_PUBLISH_QUESTIONNAIRES=false`, a strong `SEED_OWNER_PASSWORD`, no DEV flags).
4. Stripe: enable cards, Apple Pay and Google Pay; add the webhook `https://<domain>/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`.
5. Owner signs in, enrols 2-step verification, adds the Medical Council registration number (Doctors), approves questionnaire wording, loads solicitor-approved policy texts (Content) and invites staff.
6. Full checklist: `docs/architecture.md` §14.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, unit, integration (Postgres 17 service), build and Playwright e2e on every push and pull request.

## Handover

- All accounts (domain, GitHub, Vercel, Supabase, Stripe, email, Google) belong to the clinic; secrets live in the clinic's password manager.
- Data export: Admin → Export (CSV) and Admin → Privacy (per-patient subject-access zip incl. decrypted answers and documents).
- Key rotation: add a new key first in `DATA_ENCRYPTION_KEYS`, re-encrypt, then remove the old key (see architecture §9.2).
- Backups: Supabase daily backups/PITR; rehearse a restore before launch.
