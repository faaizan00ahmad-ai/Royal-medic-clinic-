# Royal Medics – client demo (branch `client-showing-only-without-supabase-and-vercel`)

This branch is **only for showing the client**. It is never merged into `main`.
It runs the complete site (public website, online booking, admin) with **no external
services**: no Supabase, no Stripe, no email provider. It can be deployed on a free
**Vercel Hobby** project.

## What is real and what is simulated

| Part                 | In this demo                                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clinic content       | Real seed content: address, phones, hours, services, prices, FAQs. No reviews, Medical Council number or patients are invented.                                               |
| Database             | Locally: embedded PGlite inside the server process. Hosted: Neon Postgres (`DATABASE_URL`), migrated and seeded during the Vercel build.                                      |
| Bookings             | Work end to end. A booking on the website shows in Admin → Appointments straight away.                                                                                        |
| Health questionnaire | The clinic's own draft wording, shortened to about 6 questions per booking (5 general + 1 for the service, plus follow-ups). Built by `scripts/make-demo-questionnaires.mjs`. |
| Uploads              | Encrypted as usual, stored on local disk (`.storage/`) or, on Vercel, in private Vercel Blob. Max 4 MB per file.                                                              |
| Payments             | Simulated ("TEST MODE" page, no money taken). Stripe keys are ignored even if set.                                                                                            |
| Email                | Never sent. Every message is stored in Admin → Emails (email log). Resend/SMTP settings are ignored even if set. No SMS.                                                      |
| Search engines       | `noindex` and `robots.txt` disallow everything.                                                                                                                               |
| Banner               | A small closable "Demo site: test data only" note on the website, and a red demo bar in the admin.                                                                            |

**Data lifetime.** Locally the demo database is kept in `./.pglite-demo/` (or in memory
with `DEMO_DB_DIR=memory://`). On Vercel the demo uses Neon Postgres, so bookings, emails
and settings **persist** between visits and deployments. Each deployment re-runs the
seed, which only fills in missing data and resets the demo admin password. To start
clean, cancel test bookings in Admin → Appointments or reset the Neon branch.

## Two booking routes (Pippo + website)

`/book` opens a chooser:

- **Already a patient here? Book with Pippo.** Opens Pippo (web, App Store, Google Play). Pippo books
  straight into the clinic's Socrates diary and takes payment in the app.
- **New patient or private service? Book on our website.** Opens this site's booking (`/book?route=web`).

Every "Book" button on the site leads to the chooser; the service or time a visitor picked is kept when
they choose the website route. Patients who are mid-booking, returning from payment or following a
"book again" link skip the chooser.

Settings (Vercel environment variables):

| Variable                             | Default                      | Meaning                                                      |
| ------------------------------------ | ---------------------------- | ------------------------------------------------------------ |
| `BOOKING_ROUTES`                     | `both`                       | `both` = chooser, `web` = website only, `pippo` = Pippo only |
| `PIPPO_BOOKING_URL`                  | `https://app.pippo.ie/login` | Replace with the clinic's own Pippo link from Lanas          |
| `PIPPO_IOS_URL`, `PIPPO_ANDROID_URL` | Pippo app store pages        | App download links                                           |

To avoid double-bookings, give the website its own times: in Admin → Hours, set the website's bookable
hours to a block the clinic reserves in Socrates (for example Tue and Thu 2–5pm), and in Admin → Services
keep online booking on only for services meant for the website route. Reception copies website bookings
into that Socrates block.

## Demo admin login

|          |                                                        |
| -------- | ------------------------------------------------------ |
| URL      | `https://<your-demo>.vercel.app/admin/login`           |
| Username | `admin` (or email `demo-admin@example.test`)           |
| Password | Local only: `edu`. Hosted demo: `DEMO_ADMIN_PASSWORD`. |

The short `edu` password only works on your own computer. A hosted demo (Vercel) refuses to
seed its database until `DEMO_ADMIN_PASSWORD` (12+ characters) is set in Vercel, and each
deploy applies it to the demo admin. Share it privately with the client; never commit it.
`DEMO_ADMIN_USERNAME` and `DEMO_ADMIN_EMAIL` change the login name.

**2-step verification stays on.** On first sign-in the admin asks you to scan a QR code
with an authenticator app (Google/Microsoft Authenticator, 1Password …) and shows
recovery codes. For a smoother client
walk-through you can switch it off with `DEMO_SKIP_2FA=true` (demo only; the admin then
shows this in its red demo bar).

## Deploy to Vercel Hobby (you do these steps)

1. **Sign in** at <https://vercel.com> (a free Hobby account; sign in with GitHub).
2. **Add New → Project**, choose the GitHub repo
   `faaizan00ahmad-ai/Royal-medic-clinic-` and click **Import**. (If Vercel cannot see
   the repo, use "Adjust GitHub App Permissions" to give it access.)
3. Framework preset: **Next.js** (detected). Root directory: the repo root. Leave the
   build and install commands at their defaults.
4. Open **Environment Variables** and add the block below. Generate fresh values on your
   computer with:

   ```
   node scripts/gen-demo-env.mjs
   ```

   It prints:

   ```
   DEMO_MODE=true
   DATA_ENCRYPTION_KEYS=demo1:<random>
   TOKEN_HMAC_SECRET=<random>
   MANAGE_TOKEN_SECRET=<random>
   SESSION_SECRET=<random>
   IP_HASH_SALT=<random>
   CRON_SECRET=<random>
   ```

   Paste all lines into the first "Key" box (Vercel splits a pasted `.env` block into
   variables). Apply them to **Production** and **Preview**. Optional:
   `DEMO_SKIP_2FA=true`, `DEMO_ADMIN_PASSWORD=...`. Do **not** add Supabase, Stripe,
   Resend or SMTP values: they are not needed (and are ignored).

5. Click **Deploy**. The first deployment builds from the default branch (`main`), which
   is not the demo, so this deployment is expected to fail or be wrong; continue with step 6.
6. Make the demo branch the production branch: **Project → Settings → Environments →
   Production → Branch Tracking**, set the branch to
   `client-showing-only-without-supabase-and-vercel`, save. Then **Deployments → … →
   Redeploy** (or push any commit to the branch). From now on every push to this branch
   redeploys the demo; pushes to `main` do nothing here. (Alternative without changing the
   production branch: every push to the branch already creates a Preview deployment with
   its own URL. Preview URLs need a Vercel login unless you turn off
   Settings → Deployment Protection → Vercel Authentication.)
7. Open the deployment URL. The demo banner should show at the bottom left. Sign in at
   `/admin/login` with the demo login above.

`APP_URL` is not needed: the demo uses the Vercel URL automatically. If you add a custom
domain, set `APP_URL=https://your-domain` and redeploy.

Notes for Hobby:

- `vercel.json` on this branch has only the **daily** cron (`/api/cron/daily`, 03:00 UTC),
  which Hobby allows. The per-minute cron from `main` is removed: booking emails are logged
  right after each action, reminders that fall due later are logged the next time someone
  uses the site, and expired slot holds are already ignored by availability.
- Hobby is for non-commercial use. This is a private preview for the client, not the live
  clinic site.
- Region: `fra1` (Frankfurt), from `vercel.json`, next to the Neon database (eu-central-1). Keep the function region in the same region as the database: production on Supabase eu-west-1 should use `dub1`.

## Run the demo locally

```
npm ci
```

Create `.env.local` from the output of `node scripts/gen-demo-env.mjs`, add
`APP_URL=http://localhost:3200`, then:

```
npm run build
npx next start -p 3200
```

(or `npx next dev -p 3200`). No `npm run db` is needed: the database starts inside the
app. Delete `.pglite-demo/` and `.storage/` to start again from a clean seed.

## How it works (for developers)

- `DEMO_MODE=true` switches it all on (`src/server/infra/demo.ts`).
- `src/server/infra/demoDb.ts`: starts PGlite, applies `prisma/migrations/*/migration.sql`,
  serves it on a private `127.0.0.1` port and runs the normal seed (`prisma/seed/run.ts`,
  shared with `npm run db:seed`). `src/server/infra/db.ts` waits for it, so the Prisma
  schema and every query stay exactly as on `main`.
- `src/server/infra/env.ts`: in demo mode Stripe, email and Supabase keys are ignored and
  not required; during `next build` missing secrets get throwaway values, so the build
  needs no secrets. At runtime the secrets above are still required and must be strong.
  The development-only flags (`DEV_SKIP_2FA`, `DEV_ALLOW_WEAK_PASSWORDS`, `E2E`) are
  still refused in production.
- Pages render per request and the data cache is bypassed (`src/server/infra/cache.ts`),
  so a page never shows rows from a different (build-time) database.
