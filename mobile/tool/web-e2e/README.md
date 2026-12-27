# Web end-to-end check for the Flutter app

Drives the app's **web build** in Chromium (Playwright) through a full booking:
Home → Services → Book → time → who → details (email typo hint) → health questions
(red-flag notice, "first unanswered question") → review → pay at the clinic → Booked → My visits.

It books for real against whatever website `SITE` points at, so use a **local demo server**,
not the live demo (each run uses one of the 4 new holds allowed per IP per 20 minutes).

```bash
# 1. Website in demo mode with an in-memory database (from the repo root)
DB_POOL_MAX=1 DEMO_MODE=true DEMO_DB_DIR=memory:// npm run build
DEMO_MODE=true DEMO_SKIP_2FA=true DEMO_DB_DIR=memory:// npx next start -p 3000

# 2. App web build (from mobile/)
flutter build web --release --no-web-resources-cdn

# 3. Serve it on :4600 with /api forwarded to the local site (from mobile/tool/web-e2e/)
SITE=http://localhost:3000 node serve.mjs ../../build/web

# 4. Run the booking (needs the playwright package; screenshots go to ./out)
node book.cjs
```

Notes:
- Restarting the website resets its memory database and its rate limits.
- Flutter web draws on a canvas; the script turns on Flutter's accessibility tree
  (`flt-semantics-placeholder`) and finds things by role and label.
- Nav-bar taps are by position (390×844 viewport, y=815).
- The month drop-down list is not in the accessibility tree, so it is tapped by position.
