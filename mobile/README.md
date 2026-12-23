# Royal Medics Android app

The app opens the Royal Medics website in a native Android shell (Capacitor), so it shows exactly
the same services, prices, packages, booking and admin as the website, from the same database.
Nothing has to be changed twice: every website change shows in the app at once.

- App id `ie.royalmedics.app`, name "Royal Medics", icon and splash from the clinic shield.
- Phone numbers, email, maps and other websites open in their own apps.
- Without internet it shows a "No internet connection" page with Try again and the
  emergency numbers.
- The Android back button goes back a page, and closes the app on the first page.

## Build an APK

Needs Node 24, Java 21 and the Android SDK (`ANDROID_HOME`).

```bash
cd mobile
npm ci
npm run apk          # android/app/build/outputs/apk/debug/app-debug.apk
```

`APP_URL` picks the site the app opens. The default is the client demo. For the live site:

```bash
APP_URL=https://royalmedics.ie npm run apk
```

GitHub Actions builds the APK on every push to `mobile-app` that touches `mobile/`
(workflow "Android APK", artifact `royal-medics-apk`). Run it by hand from the Actions tab to
choose another site.

## Before Google Play

- A release build signed with the clinic's own upload key (`npm run apk:release` after adding
  the signing settings); the debug APK is for testing on phones only.
- A Play Console account for the clinic, a privacy policy URL (the site's /privacy page),
  screenshots and the health-app declarations Google asks for.

## Ready-made APK

`apk/Royal-Medics-1.0-demo.apk` opens the client demo. It is a debug build for testing: on the
phone, allow "Install unknown apps" for the browser or file app, then open the file.
