# 5. Mobile app (Flutter)

Branch `mobile-app`, folder `mobile/`. User-facing overview: `mobile/README.md`.

## Why Flutter, and the backend

The owner compared five stacks (Flutter, React Native/Expo, native Kotlin+Swift, Capacitor,
Kotlin Multiplatform) and chose **Flutter**. An earlier Capacitor + React attempt was
replaced on 26 Dec 2026 (commit `816473f`).

The app has **no database of its own**. It books through the website's `/api/app/*` routes
(see `03-website-code.md`), so the diary, rules, emails and admin stay in one place. The
owner asked for "backend Supabase": that means pointing the website's `DATABASE_URL` /
`DIRECT_URL` at Supabase; the app does not change.

## Screens

- **Home**: navy hero "See a doctor *without the wait.*", next free GP time, your next visit,
  quick-book grid, packages carousel, trust rows, emergency card, call button.
- **Services**: Book online / Packages switch, search, category chips, service sheet,
  package detail with "Request this package" (opens the website contact form).
- **Book** (full-screen, 6 steps): service → time (day chips, 4-column grid, held with a
  countdown, auto-extends under 3 minutes, expiry sends you back to choose a time) → who
  (myself, or parent/guardian/carer/partner/other) → details (Day/Month/Year date of birth,
  sex, mobile, email with "Did you mean", address, Eircode in capitals, cover, guardian when
  under 18, interpreter, "Remember my details") → health questions (same show-if and
  red-flag rules as the website; jumps to the first unanswered question) → review (payment
  choice, 5 consents + optional marketing) → Booked / Almost done (payment).
- **My visits**: upcoming and past bookings made on this phone; Complete payment, Change or
  cancel, Remove.
- **Clinic**: call, email, directions, hours (Monday first, today highlighted), closures,
  access, emergency card, website/privacy/terms, version.

Health answers are never stored on the phone. Contact details only with "Remember my details".

## Code

| File | What |
|---|---|
| `lib/main.dart` | `AppModel` (catalogue, offline flag, bookings), `Shell` with 5-tab NavigationBar |
| `lib/api.dart` | API client (20 s timeout, offline and 429 messages), models, `SITE` |
| `lib/questions.dart` | Questionnaire rules, port of `src/lib/questionnaire/evaluate.ts` |
| `lib/format.dart` | Prices, dates, phone links, greeting, age, `suggestEmail` (port of `src/lib/email-typo.ts`) |
| `lib/store.dart` | Saved bookings and remembered details (`shared_preferences`) |
| `lib/ui.dart` | Brand colours, theme (Manrope + Instrument Serif), shared widgets |
| `lib/screens/` | `home`, `services`, `package_detail`, `booking`, `visits`, `clinic` |
| `test/widget_test.dart` | Format, email typo, questionnaire rules |
| `tool/web-e2e/` | Full booking run on the web build (Playwright) |
| `apk/royal-medics-demo-arm64.apk` | Demo APK for most phones (arm64) |
| `screenshots/` | Screens from the 26 Dec test run |

Android id: `ie.royalmedics.app`, label "Royal Medics", icon from `src/app/icon.svg`.
Fonts are bundled in `assets/fonts/` (no network font loading).

## Which website it talks to

Chosen at build time; default is the demo:

```bash
flutter build apk --release                                              # demo site
flutter build apk --release --dart-define=SITE=https://<live-domain>     # live site
```

In the web build the API base is empty (same origin), so it must be served next to the API
(the `tool/web-e2e/serve.mjs` proxy does this).

## Build and check

Flutter **3.50.4** stable (Dart 3.14). In 3.50, Material is the `material_ui` package
(`import 'package:material_ui/material_ui.dart'`). Android SDK with platform 37 /
build-tools 37 and Java 21.

```bash
cd mobile
flutter pub get
flutter analyze
flutter test
flutter build apk --release                    # one APK for all phones (~54 MB)
flutter build apk --release --split-per-abi    # smaller per-CPU APKs (arm64 ~19 MB)
flutter build web --release --no-web-resources-cdn
```

Or let GitHub build it: push to `mobile-app` (changes under `mobile/`) or run the
"Android APK" workflow by hand; download the `royal-medics-apk` artifact.

The current release APK is signed with the **debug key**: fine for testing, not for the
Play Store. For the store: create an upload keystore, add `android/key.properties` (never
commit it; store it as GitHub secrets), set `signingConfigs.release` in
`android/app/build.gradle.kts`, and build an App Bundle (`flutter build appbundle`).

## Tested (26 Dec 2026)

On the web build against a local demo server: full booking with **pay at the clinic** →
"You are booked", confirmation and clinic emails logged, visit in My visits, next visit on
Home. Also **pay online** → "Almost done" + "Payment pending". Rate-limit message shown
correctly ("Too many attempts. Please try again in 15 minutes.").

**Not yet tested on a real Android phone** (the owner is doing this), and the iOS build has
not been made (needs a Mac with Xcode and an Apple developer account).

## Next for the app

- Feedback from the phone test.
- Live site URL for the release build.
- Play Store: Google Play developer account, signing key, store listing, privacy policy URL,
  data-safety form. App Store: Apple developer account, Mac/Xcode build.
- Optional later: push reminders, sign-in to see all visits (needs a patient account system
  on the website, which does not exist today).
