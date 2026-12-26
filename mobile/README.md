# Royal Medics mobile app (Flutter)

The patient app for Royal Medics Clinic. It books through the website's `/api/app/*` routes, so
the app, the website and the admin panel share one diary, one set of booking rules and one
database. Nothing about bookings lives only on the phone.

## What it does

- **Home**: next free GP time, your next visit, quick booking, health check packages, emergency notice.
- **Services**: search, filter by category, service details, packages with what is included.
- **Booking** (6 steps): service, time (held for you while you finish, with a countdown and
  automatic extension), who it is for, patient details (checked by the server on that step:
  phone, Eircode, email, guardian for under-18s), health questions (same show-if rules and safety
  messages as the website), review with payment choice and consents.
- **My visits**: upcoming and past visits booked from this phone, with change/cancel and
  complete-payment links.
- **Clinic**: phones, email, directions, opening hours (Monday first, today highlighted),
  closures, access, privacy and terms.

Health answers are never stored on the phone. Contact details are kept only if the patient turns
on "Remember my details on this phone".

## Code

| File | What it holds |
|---|---|
| `lib/api.dart` | API client and models; `SITE` is the website the app books through |
| `lib/questions.dart` | Questionnaire rules, ported from `src/lib/questionnaire/evaluate.ts` |
| `lib/format.dart` | Prices, dates, phone links, email typo suggestion (from `src/lib/email-typo.ts`) |
| `lib/store.dart` | Visits and remembered details on the phone |
| `lib/screens/` | Home, Services, Package detail, Booking, My visits, Clinic |

## Build

Needs Flutter 3.50 (stable) and the Android SDK.

```bash
flutter pub get
flutter test
flutter build apk --release
```

The demo build talks to `https://royal-medics-client-demo.vercel.app`. For the live clinic:

```bash
flutter build apk --release --dart-define=SITE=https://royalclinicmedics.ie
```

Play Store releases need a signing key (`android/key.properties`); the plain `--release` build
above is signed with the debug key and is for testing only.

## Backend

The app has no database of its own. The website is the backend: it validates every booking and
keeps the diary in Postgres. That Postgres can be Neon (current demo) or Supabase: set
`DATABASE_URL` and `DIRECT_URL` on the website to the Supabase connection strings (pooled and
direct) and run the migrations; the app does not change.
