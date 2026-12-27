# 2. Branches, hosting and deploying

## Remotes

```bash
git remote add demo https://github.com/faaizan00ahmad-ai/royal-medics-client-demo   # if missing
```

- `origin`: `faaizan00ahmad-ai/Royal-medic-clinic-` (public).
- `demo`: `faaizan00ahmad-ai/royal-medics-client-demo` (private). Vercel builds its `main`.

## Branches

| Branch | Use |
|---|---|
| `client-showing-only-without-supabase-and-vercel` | Working branch for the client demo. New work starts here. |
| `claude/keen-fermat-xsblby` | Kept identical to the demo branch. |
| `demo/main` | Kept identical to the demo branch; pushing it deploys the live demo. |
| `main` | Production line. Gets demo work by merge, plus production-only settings (demo mode refused in production, cron schedules, Pippo chooser off by default). CI runs on every push. |
| `mobile-app` | Demo branch merged in, plus the Flutter app in `mobile/` and `.github/workflows/android.yml`. Merge the demo branch into it when the website changes. |
| `design-code-improvements` | Finished; merged into the demo branch. |

### Deploy the demo (3 pushes)

```bash
git checkout client-showing-only-without-supabase-and-vercel
git push origin client-showing-only-without-supabase-and-vercel
git push origin HEAD:claude/keen-fermat-xsblby
git push demo HEAD:main
```

Check the deploy (Vercel reports a commit status on the demo repo):

```bash
gh api repos/faaizan00ahmad-ai/royal-medics-client-demo/commits/main/status --jq .state
```

### Bring `main` up to date

`main` differs from the demo on purpose in a few files (`vercel.json` schedules,
`src/server/infra/demo.ts`). Merge, do not copy:

```bash
git checkout main && git pull
git merge client-showing-only-without-supabase-and-vercel
# keep main's vercel.json (schedules: cron-tick every 15 min + cron-daily) and main's demo guard
npm run typecheck && npm run lint && npm test
git push origin main        # CI must pass
```

As of 27 Dec 2026, `main` lacks: the app API (`53207e4`), the checklist improvements
(`d837475`), the app details check (`a7c4ae2`) and a commit that removed stray Android files
(`f65d931`). The dependency patch `747e7b2` is already on main as `c578e97`.

## Hosting

| Piece | Demo | Live (when created) |
|---|---|---|
| Vercel project | `royal-medics-client-demo`, Hobby plan, region `fra1` | New project from the same repo, see `docs/LIVE-SETUP.md`; Pro plan at launch |
| Build command | `node scripts/vercel-build.mjs` (migrate + seed when `DEMO_MODE` and `DATABASE_URL` are set) | Same script; live seed via `scripts/seed-live-db.ts` |
| Database | Neon Postgres, Frankfurt (eu-central-1), connected in Vercel → Storage | Its own Neon database (or Supabase) |
| Uploads | Vercel Blob, private store | Vercel Blob (private) or Supabase Storage |
| Email | Never sent; kept in Admin → Emails | `EMAIL_LOG_ONLY=true` until Resend/SMTP is added |
| Payments | Simulated | Pay at the clinic until Stripe keys are added |
| Cron | Daily `/api/cron/daily` (Hobby allows daily only) | `cron-tick` every 15 min + `cron-daily` (Vercel Schedules in `vercel.json` on main) |
| Search engines | `noindex` | `SITE_NOINDEX=true` until launch day |

The live project has **not been created yet**; it needs the owner's Vercel login. Steps:
`docs/LIVE-SETUP.md` (about 15 minutes).

## Environment variables (names only)

Never commit values. Generators print fresh secrets:

```bash
node scripts/gen-demo-env.mjs    # demo project
node scripts/gen-live-env.mjs    # live project on Vercel + Neon
node scripts/gen-env.mjs         # local .env.local
```

- Demo: `DEMO_MODE=true`, `DATA_ENCRYPTION_KEYS`, `TOKEN_HMAC_SECRET`, `MANAGE_TOKEN_SECRET`,
  `SESSION_SECRET`, `IP_HASH_SALT`, `CRON_SECRET`, `DEMO_ADMIN_PASSWORD` (12+ chars),
  optional `DEMO_SKIP_2FA=true`, `BOOKING_ROUTES`, `PIPPO_*`. Neon adds `DATABASE_URL`;
  Blob adds `BLOB_READ_WRITE_TOKEN`.
- Live: as in `docs/LIVE-SETUP.md` (`APP_URL`, `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD`,
  `EMAIL_LOG_ONLY`, `SITE_NOINDEX`, the secrets above; never `DEMO_*`, `E2E` or `DEV_*`).
- Full list with meanings: `README.md` → "Environment variables" and `.env.example`.
- **`DATA_ENCRYPTION_KEYS` must never be lost** on a database with real patients: it encrypts
  questionnaire answers and uploads.

## Supabase instead of Neon

The website talks to Postgres only through Prisma, so Supabase works by setting
`DATABASE_URL` (pooled, port 6543, `?pgbouncer=true&connection_limit=1`) and `DIRECT_URL`
(port 5432), then running migrations. Supabase Storage is supported for uploads
(`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, buckets). The mobile app is unaffected: it only
talks to the website.

## GitHub Actions

- `.github/workflows/ci.yml` (on `main` and PRs): gitleaks, `npm audit`, typecheck, lint,
  format check, unit, integration (Postgres 17), migration drift check, build, Playwright
  e2e, Lighthouse.
- `.github/workflows/android.yml` (on `mobile-app` when `mobile/**` changes, or by hand):
  Flutter 3.50.4, analyze, test, `flutter build apk --release`, uploads the APK as an
  artifact. Builds need no Claude session and no local machine.
