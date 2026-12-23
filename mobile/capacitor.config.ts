import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The app opens the Royal Medics website inside a native Android shell, so the app and the
 * website always show the same services, prices, booking and admin (one Neon database).
 * APP_URL picks the site: the client demo by default, the live site once it exists, e.g.
 *   APP_URL=https://royalmedics.ie npm run apk
 */
const url = process.env.APP_URL ?? "https://royal-medics-client-demo.vercel.app";

const config: CapacitorConfig = {
  appId: "ie.royalmedics.app",
  appName: "Royal Medics",
  webDir: "www",
  server: {
    url,
    // Shown when the phone is offline or the site cannot be reached.
    errorPath: "offline.html",
    androidScheme: "https",
  },
  android: {
    // Only the clinic site opens inside the app; phone, email, maps and other sites open
    // in their own apps.
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: "#17335b",
      showSpinner: false,
    },
    StatusBar: { backgroundColor: "#17335b", style: "DARK", overlaysWebView: false },
  },
};

export default config;
