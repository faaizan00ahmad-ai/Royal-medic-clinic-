// Writes the site address the app opens into www/app-url.js, for the offline page's "Try again".
import { writeFileSync } from "node:fs";
const url = process.env.APP_URL ?? "https://royal-medics-client-demo.vercel.app";
writeFileSync(new URL("../www/app-url.js", import.meta.url), `window.__appUrl = ${JSON.stringify(url)};\n`);
