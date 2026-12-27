# 3. Website code: map and rules

One Next.js 15.5 App Router app (TypeScript strict) at the repo root. Prisma 7 with the
`@prisma/adapter-pg` adapter. Zod schemas are shared by the browser and the server.

## Where things are

| Path | What |
|---|---|
| `src/app/(site)/` | Public pages: home, about, services, packages, prices, contact, faqs, legal, `evening-weekend-gp-dublin` |
| `src/app/book/` | Booking wizard (`Wizard.tsx`), mock checkout, payment return |
| `src/app/appointment/[token]` | Patient self-service from the email link (view, calendar, change, cancel) |
| `src/app/admin/` | Admin: login, invite, reset, 2FA setup, and `(app)/` with appointments, walk-in, patients, services, doctors, hours, closed-days, questionnaires, content, emails, enquiries, staff, audit, export, privacy, jobs, settings, account |
| `src/app/api/` | `availability`, `app/*` (mobile app), `admin`, `consent`, `cron`, `health`, `ics`, `stripe`, `uploads` |
| `src/app/security.txt/` | `/.well-known/security.txt` (via a rewrite in `next.config.ts`) |
| `src/app/manifest.ts`, `error.tsx`, `global-error.tsx` | Web manifest; friendly error pages |
| `src/server/domain/` | Business logic: availability, booking (holds, submit, manage, staff), payments, patients, questionnaires, notifications, uploads, privacy, staff, security, audit, content, dashboard, jobs |
| `src/server/infra/` | db, env validation, demo mode (`demo.ts`, `demoDb.ts`), rate limits, crypto, tokens, email, storage, settings, cache, logger, sentry |
| `src/lib/` | Shared helpers: schemas, questionnaire `evaluate.ts`, format, time, Irish holidays, email templates, `email-typo.ts`, `formSubmit.ts` |
| `src/components/` | booking, home, packages, site, motion, ui, demo |
| `src/content/packages.ts` | Health packages (static content and prices) |
| `src/styles/` | `globals.css`, `sanctuary.css` (the chosen design) |
| `prisma/schema.prisma`, `prisma/migrations/` | Database schema |
| `prisma/seed/` | `run.ts` (main seed), `catalogue.ts` (services, FAQs), `dublin-update.ts` (Dublin move, team, client prices), `data/` |
| `scripts/` | `vercel-build.mjs`, env generators, `dev-db.mjs` (local PGlite), seed runners, demo questionnaires |
| `public/brand/` | Logo and app icons |

## Rules the code relies on

- **Seed never overwrites admin edits.** Upserts use `update: {}`. Data fixes in the seed
  change a field only while it still holds the old seed value.
- **Prices:** bookable services are DB rows (`Service.priceCents` / `priceText`), seeded from
  `prisma/seed/catalogue.ts` and updated by `dublin-update.ts`. Packages are static in
  `src/content/packages.ts`. The prices page shows both (services except category
  "packages", plus `PACKAGES`). Retired package service pages redirect on the server.
- **Address pending:** `addressPending(location)` in `src/server/domain/content/index.ts`
  is true while the Eircode is empty. Then pages say "Dublin" and "Clinic address to be
  confirmed", hide map and directions, and leave street and postcode out of the JSON-LD.
- **Demo mode** (`DEMO_MODE=true`, `src/server/infra/demo.ts`): embedded PGlite when there is
  no `DATABASE_URL` (or `DEMO_DB_DIR`), simulated payments, emails only logged, `noindex`,
  demo banner, demo admin. Production on `main` refuses demo mode.
- **Env validation** (`src/server/infra/env.ts`) runs at boot in production and refuses weak
  or missing secrets and any `DEV_*` / `E2E` flags.
- **Rate limits** (`src/server/infra/rateLimit.ts`, stored in Postgres): `holdIp` 20 per 10
  min, `holdNewIp` 4 per 20 min, `submitIp` 10 per hour and 6 per day, `contactIp` 5 per hour,
  `availabilityIp` 120 per minute, login limits per IP and account. 429 responses carry
  `Retry-After`. The E2E bypass works only outside production.
- **Hold length** comes from the admin setting `booking.holdMinutes` (the demo shows about
  20 minutes). Do not hard-code "10 minutes" anywhere.
- **Uploads** are encrypted, checked by magic bytes, and capped at 4 MB (Vercel's 4.5 MB
  request limit).
- **Questionnaires** only show to patients after a doctor approves each version in the admin
  (locally `DEV_SHOW_UNAPPROVED_QUESTIONNAIRES=true` shows drafts). Red-flag answers show
  emergency advice (112/999).
- **Forms keep their values after a failed submit** (`keepFieldsOnSubmit` in
  `src/lib/formSubmit.ts`, because React 19 resets action forms).
- **Caching:** public pages use ISR (revalidate 300); the demo bypasses the data cache so a
  page never shows build-time rows.

## Mobile app API (`src/app/api/app/*`)

JSON in, `{ ok: true, data }` or `{ ok: false, error, message, fields? }` out, `no-store`.
The app has no cookies: the hold token travels in the body. Same domain code, rules, rate
limits and emails as the website.

| Route | Method | Does |
|---|---|---|
| `/api/app/catalogue` | GET | Services, packages, clinic details, hours, closures |
| `/api/availability?service=&from=&days=` | GET | Free times (shared with the website) |
| `/api/app/hold` | POST / PATCH / DELETE | Hold a time (with `previousToken` to swap) / extend / release |
| `/api/app/questions` | POST | Questionnaire for the held service |
| `/api/app/check-details` | POST | Validate patient details with the booking rules; stores nothing |
| `/api/app/book` | POST | Book; returns the confirmation or a checkout URL |

Tests: `tests/e2e/app-api.spec.ts`.
