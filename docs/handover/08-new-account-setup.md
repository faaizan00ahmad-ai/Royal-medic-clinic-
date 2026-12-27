# 8. Moving to another Claude account or machine

Chats do not move between Claude accounts. Everything the work needs is in GitHub, Vercel
and Neon, so a new account only needs access to those.

## Claude Code on the web (cloud sessions)

1. In the new Claude account, connect GitHub (the same GitHub user, or a user added as a
   collaborator on both repos) and install the Claude GitHub App on:
   - `faaizan00ahmad-ai/Royal-medic-clinic-`
   - `faaizan00ahmad-ai/royal-medics-client-demo` (needed to deploy the demo)
2. Create an environment with network access to these hosts (package registries and GitHub
   are usually allowed already):
   - `vercel.com`, `api.vercel.com`, `royal-medics-client-demo.vercel.app` (check deploys)
   - `dl.google.com` (Android SDK and Gradle plugins for local APK builds)
   - `pippo.ie`, `www.pippo.ie` (only if Pippo pages need checking)
   - your Supabase project host (only if moving the database to Supabase)
3. Optional setup script, so each new session has Flutter and the Android SDK. Try each line
   in a session first; versions as used on 26 Dec 2026:

   ```bash
   git clone --depth 1 -b 3.50.4 https://github.com/flutter/flutter.git /opt/flutter
   # Android command-line tools from dl.google.com, then:
   # sdkmanager "platforms;android-37" "build-tools;37.0.0" "platform-tools"
   # yes | sdkmanager --licenses
   ```

   Not required: GitHub Actions builds the APK on every push to `mobile-app`.
4. Start a session on the repo with branch `client-showing-only-without-supabase-and-vercel`
   (or `mobile-app` for app work) and send:

   > Read HANDOVER.md and everything in docs/handover/, check it against git log, then
   > continue. Reply to me in Hindi/Hinglish.

5. The demo push needs the `demo` remote:
   `git remote add demo https://github.com/faaizan00ahmad-ai/royal-medics-client-demo`.

## Your own computer

```bash
git clone https://github.com/faaizan00ahmad-ai/Royal-medic-clinic-.git
cd Royal-medic-clinic-
git checkout client-showing-only-without-supabase-and-vercel
npm ci
DEMO_MODE=true DEMO_SKIP_2FA=true DEMO_DB_DIR=memory:// npx next dev -p 3000
```

For the app: install Flutter 3.50.4 and Android Studio, then `cd mobile && flutter run`.

## Things that stay with accounts, not the repo

| Thing | Where it lives | Note |
|---|---|---|
| Demo secrets and `DEMO_ADMIN_PASSWORD` | Vercel project env | Read them in Vercel; never commit |
| Database | Neon (via Vercel → Storage) | Not tied to Claude |
| Old chat history | The old Claude account | Not needed: this folder replaces it |
| Personal Claude preferences and memory | Each Claude account | Tell the new account your preferences again |
| Vercel CLI / MCP login | Per session | The Vercel connector needs authorising in the new account if you want Claude to deploy or read logs directly |
