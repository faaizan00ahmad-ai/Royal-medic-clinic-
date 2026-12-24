import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Royal Medics Android app: its own phone screens (app/, built into www/) that book through the
 * website's API (/api/app/*), so services, prices, free times and bookings are the same as on the
 * website, from the same database. APP_URL (at build time, see vite.config.ts) picks the site.
 */
const config: CapacitorConfig = {
  appId: "ie.royalmedics.app",
  appName: "Royal Medics",
  webDir: "www",
  server: { androidScheme: "https" },
  android: { allowMixedContent: false },
  plugins: {
    // Native HTTP for fetch(): the API is on the website's domain, no browser CORS in the way.
    CapacitorHttp: { enabled: true },
    SplashScreen: { launchShowDuration: 900, backgroundColor: "#17335b", showSpinner: false },
    SystemBars: { style: "LIGHT", insetsHandling: "css" },
  },
};

export default config;
