# 4. Testing: every check and how to run it

Run from the repo root after `npm ci`. Node 20.19+ (CI uses 20.19; Node 22/24 also work).

## Quick checks

```bash
npm run typecheck
npm run lint
npm run format:check
npm test                      # unit tests (Vitest): 93 passing on 27 Dec 2026
```

## Integration tests (real Postgres)

```bash
npm run test:int              # in-memory PGlite, or set INTEGRATION_DATABASE_URL
```

Covers holds under concurrency, booking submit, payments and refunds, patient matching,
staff auth with TOTP, audit trigger, retention.

## Build

```bash
DB_POOL_MAX=1 DEMO_MODE=true DEMO_DB_DIR=memory:// npm run build
```

`DB_POOL_MAX=1` keeps the build from opening many connections. Stop any `next dev` first:
it shares `.next/` with the build.

## End-to-end (Playwright)

Specs in `tests/e2e/`: `booking.spec.ts`, `admin.spec.ts`, `website.spec.ts`,
`app-api.spec.ts`, `a11y.spec.ts` (axe). 33 tests on the demo branch.

```bash
DEMO_MODE=true DEMO_DB_DIR=memory:// E2E=true DEV_SHOW_UNAPPROVED_QUESTIONNAIRES=true \
SEED_REQUIRE_2FA=false E2E_ADMIN_USER=admin E2E_ADMIN_PASSWORD=edu BOOKING_ROUTES=both \
npx playwright test --trace off --reporter=line
```

- `edu` is the **local-only** demo admin password; hosted demos refuse it.
- In a cloud container with a pre-installed Chromium, use a small wrapper config that sets
  `launchOptions.executablePath` to that Chromium and `webServer.cwd` to the repo root,
  then pass it with `-c`.
- Outbound photo hosts (e.g. images.pexels.com) may be blocked in a sandbox; "fetch failed"
  lines from the image optimiser are then expected and harmless.
- To test the live demo instead: `E2E_BASE_URL=https://royal-medics-client-demo.vercel.app`.
  This writes test bookings into the demo database; cancel them afterwards in Admin →
  Appointments.

## Run the site locally like the demo

```bash
DEMO_MODE=true DEMO_SKIP_2FA=true DEMO_DB_DIR=memory:// npx next start -p 3000
# or: npx next dev -p 3000
```

Admin: http://localhost:3000/admin/login, user `admin`, password `edu`. Emails appear in
Admin → Emails. Restarting clears the memory database and the rate-limit counters.

## Speed and quality

- Lighthouse runs in CI (`lighthouserc.json`). By hand:
  `npx -y lighthouse@12 <url> --preset=desktop --chrome-flags="--headless=new --no-sandbox"`.
- On live pages use `waitUntil: "load"` in Playwright scripts; `networkidle` can time out
  because of the keep-warm request.

## Mobile app checks

See `05-mobile-app.md`: `flutter analyze`, `flutter test`, and the web booking run in
`mobile/tool/web-e2e/`.

## Last results (27 Dec 2026)

| Check | Result |
|---|---|
| Typecheck, lint | Clean |
| Unit | 93 / 93 |
| E2E (demo branch, local) | Full run 32 passed, 1 failed (a bug in the new app-details test). The test was fixed and passes on its own; a fresh full run is worth doing |
| Live demo after deploy | Pages and `/api/app/catalogue` return 200 in 0.2–1.3 s; manifest, icons, security.txt 200 |
| `main` CI | Green on `c578e97` |
| Flutter | analyze clean, 3 / 3 tests, full booking passes on web, GitHub APK build green |
