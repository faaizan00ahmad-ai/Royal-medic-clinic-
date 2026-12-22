// LIVE deployment (DEMO_MODE off) on the free Vercel + Neon stack: prints the environment
// variables with fresh random secrets. Paste the output into Vercel → Project → Settings →
// Environment Variables (the "paste .env" box accepts it as-is), then fill in the values marked
// FILL_IN. Connect Neon and a private Blob store from the project's Storage tab: they add
// DATABASE_URL, DATABASE_URL_UNPOOLED and BLOB_READ_WRITE_TOKEN themselves.
// Run: node scripts/gen-live-env.mjs
import { randomBytes } from "node:crypto";

const secret = () => randomBytes(32).toString("base64url");
const lines = [
  "APP_URL=https://FILL_IN.vercel.app",
  `DATA_ENCRYPTION_KEYS=k1:${randomBytes(32).toString("base64")}`,
  `TOKEN_HMAC_SECRET=${secret()}`,
  `MANAGE_TOKEN_SECRET=${secret()}`,
  `SESSION_SECRET=${secret()}`,
  `IP_HASH_SALT=${secret()}`,
  `CRON_SECRET=${secret()}`,
  "SEED_OWNER_EMAIL=FILL_IN",
  "SEED_OWNER_USERNAME=admin",
  `SEED_OWNER_PASSWORD=${randomBytes(15).toString("base64url")}`,
  "EMAIL_LOG_ONLY=true",
  "SITE_NOINDEX=true",
  "BOOKING_ROUTES=both",
];
console.log(lines.join("\n"));
