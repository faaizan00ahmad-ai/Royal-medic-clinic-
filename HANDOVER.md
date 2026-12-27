# Royal Medics: handover (start here)

This file and `docs/handover/` hold everything needed to carry on the project from a new
machine, a new developer, or a new Claude Code session/account, without the old chat.

**For a new Claude Code session:** read this file, then the files in `docs/handover/` in
order, before changing anything. Check facts against the code and `git log`: the docs
describe the state on **27 December 2026**.

## What this project is

Royal Medics (Royal Medical Clinic) is a new private medical clinic in **Dublin, Ireland**,
offering GP care plus access to consultants in several specialties. Client: **Dr Khalid
Siddig** (one of several doctors on the team).

We are building:

| Part | Tech | Where |
|---|---|---|
| Public website (Home, Services, Packages, Prices, About, Contact, FAQs, legal pages) | Next.js 15 App Router, TypeScript | `src/app/(site)` |
| Online booking (live times, held slot, patient details, health questions, consents, payment) | Same app | `src/app/book`, `src/server/domain/booking` |
| Clinic admin (diary, walk-ins, patients, services and prices, doctors, hours, questionnaires, content, emails, staff, audit, exports) | Same app | `src/app/admin` |
| JSON API for the mobile app | Same app | `src/app/api/app/*` |
| Patient mobile app (Android + iOS) | Flutter 3.50 | `mobile/` (branch `mobile-app`) |
| Database | Postgres through Prisma 7 (Neon now; Supabase also works) | `prisma/` |

## Links

| What | Where |
|---|---|
| Main repo | https://github.com/faaizan00ahmad-ai/Royal-medic-clinic- (**public**) |
| Demo repo (mirror of the demo branch; Vercel deploys it) | `faaizan00ahmad-ai/royal-medics-client-demo` (private) |
| Live client demo | https://royal-medics-client-demo.vercel.app |
| Demo admin | https://royal-medics-client-demo.vercel.app/admin/login (password is the Vercel env `DEMO_ADMIN_PASSWORD`; ask the owner, never commit it) |
| Android APK builds | GitHub → Actions → "Android APK" on branch `mobile-app` → artifact `royal-medics-apk` |

## Branches in one glance

| Branch | Purpose | State (27 Dec 2026) |
|---|---|---|
| `client-showing-only-without-supabase-and-vercel` | **The working branch.** Client demo; everything new lands here first | Head `a7c4ae2`, deployed |
| `claude/keen-fermat-xsblby` | Copy of the demo branch (Claude's push branch) | Same as demo |
| `demo` remote `main` | Demo repo; every push redeploys the live demo | Same as demo |
| `main` | Production line (live clinic site later) | `c578e97`, CI green; **missing the last 4 demo commits** (app API, checklist improvements) |
| `mobile-app` | Demo branch + the Flutter app in `mobile/` | `816473f` + handover docs |
| `design-code-improvements` | Already merged into the demo branch | Can be deleted |

Details and push commands: `docs/handover/02-branches-and-deploy.md`.

## Read next

1. `docs/handover/01-project-and-client.md`: client, brand direction, decisions, what the client still owes us
2. `docs/handover/02-branches-and-deploy.md`: branches, Vercel, Neon, Blob, env vars, how to deploy
3. `docs/handover/03-website-code.md`: code map and the rules the code relies on
4. `docs/handover/04-testing.md`: every check and the exact commands
5. `docs/handover/05-mobile-app.md`: the Flutter app, build and test
6. `docs/handover/06-work-history.md`: what was done, in order
7. `docs/handover/07-pending-and-next-steps.md`: open work, risks, client questions
8. `docs/handover/08-new-account-setup.md`: moving to another Claude account or machine
9. `docs/handover/BRAND-BRIEF.md`: homepage brief and prompts from the client's vision

Older docs that are still correct: `README.md` (full setup, env vars, production deploy),
`DEMO.md` (demo mode), `docs/LIVE-SETUP.md` (live site on Vercel + Neon), PDF reports in
`docs/reports/`, `mobile/README.md`.

## Working rules used so far

- Keep the demo branch, `claude/keen-fermat-xsblby` and the demo repo in step (3 pushes).
- Never commit secrets: the repo is public. `.env*` files are ignored; secrets live in Vercel.
- Never commit build output (`.next/`, `mobile/build/`, Android `build/` folders). Use explicit
  paths with `git add`.
- No force-push; fix mistakes with a new commit.
- Prices come from the client's Dublin price list; never invent prices, reviews, doctors or
  Medical Council numbers.
- The project owner writes in Hindi/Hinglish; reply the same way. Text for the client is in
  plain English.
