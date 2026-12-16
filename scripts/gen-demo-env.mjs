// CLIENT DEMO BRANCH ONLY: prints the environment variables for a Vercel Hobby demo
// deployment, with fresh random secrets. Paste the output into Vercel → Project →
// Settings → Environment Variables (the "paste .env" box accepts it as-is).
// Run: node scripts/gen-demo-env.mjs
import { randomBytes } from "node:crypto";

const secret = () => randomBytes(32).toString("base64url");
const lines = [
  "DEMO_MODE=true",
  `DATA_ENCRYPTION_KEYS=demo1:${randomBytes(32).toString("base64")}`,
  `TOKEN_HMAC_SECRET=${secret()}`,
  `MANAGE_TOKEN_SECRET=${secret()}`,
  `SESSION_SECRET=${secret()}`,
  `IP_HASH_SALT=${secret()}`,
  `CRON_SECRET=${secret()}`,
];
console.log(lines.join("\n"));
