/**
 * CLIENT DEMO build: when a hosted demo database is connected (DEMO_MODE + DATABASE_URL, e.g.
 * Neon on Vercel), apply migrations and the idempotent demo seed before building, so every
 * deploy keeps the shared database in step with the code. Otherwise a plain build.
 */
import { execSync } from "node:child_process";

const run = (cmd, env = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });
const demo = process.env.DEMO_MODE === "true" || process.env.DEMO_MODE === "1";
const direct = process.env.DATABASE_URL_UNPOOLED || process.env.DIRECT_URL || process.env.DATABASE_URL;

run("npx prisma generate");
if (demo && process.env.DATABASE_URL) {
  console.log("[demo] hosted database connected: migrating and seeding");
  run("npx prisma migrate deploy", { DIRECT_URL: direct });
  run("npx tsx scripts/seed-demo-db.ts", { DIRECT_URL: direct });
}
run("npx next build");
