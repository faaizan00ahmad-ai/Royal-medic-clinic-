/**
 * Vercel build. When a hosted database is connected (DATABASE_URL, e.g. Neon), apply migrations
 * and the idempotent seed before building, so every deploy keeps the database in step with the code:
 * - CLIENT DEMO (DEMO_MODE=true): demo seed with the demo admin.
 * - LIVE (DEMO_MODE off), production deployments only: live seed (owner created once, 2FA required).
 * Otherwise a plain build.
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
} else if (!demo && process.env.DATABASE_URL && process.env.VERCEL_ENV === "production") {
  console.log("[live] database connected: migrating and seeding missing base data");
  run("npx prisma migrate deploy", { DIRECT_URL: direct });
  run("npx tsx scripts/seed-live-db.ts", { DIRECT_URL: direct });
}
run("npx next build");
