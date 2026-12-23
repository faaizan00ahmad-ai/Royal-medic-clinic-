# Royal Medics – live admin and website on the free Vercel + Neon stack

The live site is built from the `main` branch of `Royal-medic-clinic-`. It has **no** `DEMO_MODE`
(on `main` a production deployment refuses it), so it has:

- a real owner account, with 2-step verification (authenticator app) required at first sign-in;
- no demo banner, no demo admin, no simulated payments;
- one Neon Postgres database shared by the admin and the website, so every admin change shows
  on the site (pages refresh within about 5 minutes, or at once where the admin revalidates).

## What is free and what is not

| Part                 | Live, free stack                                                          | Later, at launch                                  |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------- |
| Hosting              | Vercel Hobby                                                              | Vercel Pro (Hobby is for non-commercial use only) |
| Database             | Neon free (Frankfurt), connected from Vercel → Storage                    | Neon paid plan with longer backup history         |
| Patient file uploads | Vercel Blob, **private** store, connected from Vercel → Storage           | Same                                              |
| Payments             | No Stripe: every booking is **pay at the clinic**                         | Add Stripe keys to turn on online payment         |
| Email                | `EMAIL_LOG_ONLY=true`: emails are kept in Admin → Emails and **not sent** | Add Resend (`RESEND_API_KEY`) or Gmail SMTP       |
| Search engines       | `SITE_NOINDEX=true`: hidden from Google until launch                      | Remove `SITE_NOINDEX` on launch day               |
| Background jobs      | Every 15 minutes (reminders, expired holds), daily clean-up at 03:00      | Pro: change `cron-tick` to every minute           |

## Set-up (about 15 minutes, in the Vercel dashboard)

1. **New project.** Vercel → Add New → Project → import the GitHub repository
   `Royal-medic-clinic-` (production branch `main`), and name it, for example, `royal-medics-live`.
   Do not deploy yet if Vercel offers to (or let the first deploy fail; it is redeployed in step 5).
2. **Database.** Project → Storage → Create → **Neon** → region Frankfurt (eu-central-1) →
   connect to the project (all environments). This adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. **File storage.** Project → Storage → Create → **Blob** → access **Private** → connect.
   This adds `BLOB_READ_WRITE_TOKEN`.
4. **Settings.** Run `node scripts/gen-live-env.mjs` (or ask your developer for the generated
   block), then Project → Settings → Environment Variables → paste it. Fill in:
   - `APP_URL`: the project's address, e.g. `https://royal-medics-live.vercel.app`
     (later the clinic domain).
   - `SEED_OWNER_EMAIL`: the clinic owner's sign-in email.
   - `SEED_OWNER_PASSWORD`: already generated (16+ characters); keep it somewhere safe.
     Never set `DEMO_MODE`, `DEMO_SKIP_2FA`, `E2E` or `DEV_*` on this project.
5. **Deploy.** Deployments → Redeploy. The build applies the database migrations, fills the
   database with the clinic's content, services, prices and hours, and creates the owner account.
6. **First sign-in.** Open `APP_URL/admin/login`, sign in with username `admin` (or the owner
   email) and the password, then scan the QR code with Google Authenticator or Microsoft
   Authenticator. Save the recovery codes it shows.
7. **Tidy up.** After the first sign-in, delete `SEED_OWNER_PASSWORD` from the Vercel settings and
   change the password in the admin. Later deploys never reset the owner account.

## Before real patients book

- **Health questionnaires**: they stay hidden from patients until a doctor approves each one in
  Admin → Questionnaires (until then the booking says "No questions for this appointment").
- **Legal pages**: privacy, terms, cookies and cancellation are drafts for solicitor review.
- **Clinic address**: add the Dublin address and Eircode in Admin → Settings; the map and
  directions then appear on the site.
- **Email**: add Resend or SMTP and remove `EMAIL_LOG_ONLY`, so patients get confirmations.
- **Hosting**: move the project to Vercel Pro and connect the clinic domain.

## Booking routes (Pippo)

`BOOKING_ROUTES` defaults to `web` on the live site: every "Book" button goes to this site's booking.
Set it to `both` to show the Pippo / website chooser once the clinic decides how the two diaries
share doctor time (see DEMO.md).

## Scheduled jobs

`vercel.json` runs `/api/cron/tick` every 15 minutes (reminder emails, expired holds, payment checks)
and `/api/cron/daily` at 03:00 with Vercel Schedules. Both check `CRON_SECRET`. Vercel Hobby allows
every 15 minutes at most; on Pro, change `cron-tick` to `* * * * *`.

## Keeping the demo

The client demo (`royal-medics-client-demo.vercel.app`) is built from the
`client-showing-only-without-supabase-and-vercel` branch with `DEMO_MODE=true` and its own Neon
database. Its data is separate from the live site.

## Tests

`npm run test:e2e:live` runs the live-mode browser tests (CI job `live-mode`): a production build
with no demo mode, no Stripe, Blob storage and the live seed, reached over HTTPS through a small
local proxy like Vercel's edge.
