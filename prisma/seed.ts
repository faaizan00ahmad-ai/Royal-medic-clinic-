/**
 * Seed: production-safe base data (location, doctor, services, hours, FAQs, content,
 * templates, questionnaires, owner user). Idempotent: existing rows are left as edited
 * in admin; only missing rows are created. Questionnaires get a new version only
 * when the draft file content changed. The body lives in prisma/seed/run.ts.
 *
 * Run: npm run db:seed  (reads .env.local then .env)
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ path: ".env", quiet: true });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { runSeed } from "./seed/run";

const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable",
  }),
});

const production = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";

runSeed(db, {
  publish: (process.env.SEED_PUBLISH_QUESTIONNAIRES ?? "true") === "true",
  require2fa: (process.env.SEED_REQUIRE_2FA ?? "true") === "true",
  owner: {
    email: process.env.SEED_OWNER_EMAIL ?? "owner@example.test",
    username: process.env.SEED_OWNER_USERNAME ?? null,
    password: process.env.SEED_OWNER_PASSWORD,
    name: process.env.SEED_OWNER_NAME ?? "Dr Khalid Siddig",
    weakAllowed: !production && process.env.DEV_ALLOW_WEAK_PASSWORDS === "true",
  },
  googlePlaceId: process.env.GOOGLE_PLACE_ID,
  ga4Id: process.env.NEXT_PUBLIC_GA4_ID,
})
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => void db.$disconnect());
