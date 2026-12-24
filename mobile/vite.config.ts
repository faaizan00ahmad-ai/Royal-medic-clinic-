import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

/**
 * The app's screens (app/) build into www/, which Capacitor packs into the APK.
 * "@/..." imports the website's own shared code (booking schemas, questionnaire rules,
 * formatting), so the app checks a booking exactly as the website does.
 * APP_URL is the site whose API the app books through.
 */
const site = process.env.APP_URL ?? "https://royal-medics-client-demo.vercel.app";

export default defineConfig({
  root: "app",
  base: "./",
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  define: { __SITE__: JSON.stringify(site) },
  build: { outDir: "../www", emptyOutDir: true, target: "es2022", assetsInlineLimit: 0 },
  // Browser preview (npm run dev): API calls go through Vite to the site, as the app's native HTTP does.
  server: { proxy: { "/api": { target: site, changeOrigin: true, secure: true } } },
});
