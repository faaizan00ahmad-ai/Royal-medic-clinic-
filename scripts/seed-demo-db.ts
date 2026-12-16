/**
 * CLIENT DEMO: seed a hosted demo database (e.g. Neon) exactly as the embedded demo
 * database seeds itself: real clinic content, demo-length questionnaires, demo admin.
 * Run after migrations:
 *   DIRECT_URL=<unpooled url> npx prisma migrate deploy
 *   DIRECT_URL=<unpooled url> DEMO_SKIP_2FA=true npx tsx scripts/seed-demo-db.ts
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { runSeed } from "../prisma/seed/run";

const DEMO_ADMIN = {
  email: (process.env.DEMO_ADMIN_EMAIL || "demo-admin@example.test").toLowerCase(),
  username: (process.env.DEMO_ADMIN_USERNAME || "admin").toLowerCase(),
  password: process.env.DEMO_ADMIN_PASSWORD || "edu",
  name: "Dr Khalid Siddig",
};

// A hosted demo is reachable by anyone with the link: never seed it with the documented local password.
if (process.env.VERCEL && (process.env.DEMO_ADMIN_PASSWORD ?? "").length < 12)
  throw new Error("Set DEMO_ADMIN_PASSWORD (12+ characters) in Vercel before seeding a hosted demo database");

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Set DIRECT_URL (or DATABASE_URL) to the demo database");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 1 }) });
void runSeed(db, {
  publish: true,
  require2fa: process.env.DEMO_SKIP_2FA !== "true",
  questionnaireFile: "questionnaires-demo.json",
  owner: { ...DEMO_ADMIN, weakAllowed: true },
  log: (...a: unknown[]) => console.log(...a),
})
  .then(() => console.log("demo seed done"))
  .finally(() => db.$disconnect());
