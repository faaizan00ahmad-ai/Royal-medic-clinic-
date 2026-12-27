# 6. Work history (most recent last)

A short record so the reasons behind the current state are not lost. Commit hashes are on
the demo branch unless noted. `git log` has the full detail.

## Phase 1 (from 29 Nov 2026)

Full Phase 1 app on `main`: public site, booking with holds and questionnaires, Stripe,
patient self-service links, admin with roles, 2FA, audit log, exports, privacy tools, CI.

## Client demo (to 16 Dec 2026)

- Demo branch `client-showing-only-without-supabase-and-vercel` created to show the client
  without Supabase or Stripe: demo mode, embedded database, simulated payments, logged emails.
- Separate private repo `royal-medics-client-demo` created as the Vercel source; deployed on
  Vercel Hobby.
- Pippo/Socrates research: Pippo cannot take website payments; decided on **two booking
  routes** (Pippo for existing patients, website for new patients and private services),
  controlled by `BOOKING_ROUTES`.
- **Neon** Postgres and **Vercel Blob** connected (before that, each Vercel instance had its
  own embedded database, so bookings failed and admins were logged out).
- Flaws audit, testing plan and page-by-page UI/UX plan (16 Dec): security fixes (demo admin
  hardening, banners, upload size), public and admin UI passes, admin e2e tests added.
- Merged the demo improvements into `main` with production safeguards (`13d9cba`).

## Brand and design (16–21 Dec)

- Client feedback: the homepage looked like any GP site. Questions sent; client replied with
  his vision (see `01-project-and-client.md`). Wrote `BRAND-BRIEF.md` with prompts.
- Four homepage concepts shown (`99f3fd0`, `c4a96d3`); **Sanctuary** chosen and applied
  site-wide with health packages (`a69dfa3`, `aefe591`).
- Colours matched to the logo, scroll-path animations (`ead485b`); mobile/desktop pass
  (`21a5d94`); UI/UX audit PDF and fixes (`92dbd65`, `999c874`).
- Speed work: lighter images and animations, keep-warm request so the Neon database wakes
  early (`40a5afb`, `161b56b`, `66e9573`, `e3dd64a`, `e763a4b`).
- Code review findings fixed (`e7a7d51`); package card contrast and image-only section fixed
  (`5623323`).
- Status, audit, competitor research and plan report (`70fa64d`, PDF in `docs/reports/`).

## Dublin update and live mode (21–23 Dec)

- Clinic moved to Dublin, wider medical team, client's Dublin price list applied
  (`e109181`, `dfda85a`); retired package service pages redirect (`55e1026`).
- **Live mode** on the free Vercel + Neon stack: real owner with 2FA, pay at the clinic,
  emails logged, `noindex` (`8dd6db6`, `docs/LIVE-SETUP.md`).
- Website test report (`004a4cf`), packages page fixes (`70c0902`, `e11f260`).
- Merged into `main` with a live-mode CI test (`0d8f153`, `c578e97` on main; CI green).

## Mobile app and checklists (23–26 Dec)

- App API on the website (`53207e4`); stray Android build output removed (`f65d931`).
- Owner shared two checklists ("1000 design improvements" and "1000 code improvements").
  The items that fit and were missing were applied on branch `design-code-improvements`
  and merged (`d837475`): email typo suggestion, Eircode capitals keyboard, no spellcheck on
  email/phone, leave-page warning during booking, noscript message, friendly error pages,
  web manifest and icons, `security.txt`, `Retry-After` on 429s, 10-second timeout on the
  Google reviews fetch, `color-scheme: light`, `rel="noopener"` on new-tab links.
- App details check endpoint (`a7c4ae2`). Deployed to the demo.
- Flutter app built, tested end to end on the web build, APK built locally and on GitHub
  Actions; pushed to `mobile-app` (`816473f`). APK and screenshots sent to the owner, plus a
  client message about the app.

## 27 Dec

- These handover documents added so work can continue from another Claude account or
  machine.
