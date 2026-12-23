/**
 * LIVE deployment seed (free Vercel + Neon stack, DEMO_MODE off). Runs during the production
 * build after `prisma migrate deploy`. Idempotent: only missing rows are created, so content,
 * prices and settings edited in the admin are kept. The owner account is created once from
 * SEED_OWNER_EMAIL / SEED_OWNER_USERNAME / SEED_OWNER_PASSWORD and is never reset by later deploys;
 * two-step verification (authenticator app) is required at the first sign-in.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { runSeed } from "../prisma/seed/run";

const email = process.env.SEED_OWNER_EMAIL?.trim() ?? "";
const password = process.env.SEED_OWNER_PASSWORD ?? "";
if (!email)
  throw new Error("Set SEED_OWNER_EMAIL (the clinic owner's sign-in email) before the first live deploy");
if (password && password.length < 12) throw new Error("SEED_OWNER_PASSWORD must be at least 12 characters");

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (Neon) before seeding the live database");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 1 }) });

async function main() {
  const exists = await db.user.findFirst({ where: { role: "OWNER" }, select: { id: true } });
  if (!exists && !password)
    throw new Error(
      "Set SEED_OWNER_PASSWORD (12+ characters) for the first live deploy; it creates the owner account",
    );
  await runSeed(db, {
    publish: (process.env.SEED_PUBLISH_QUESTIONNAIRES ?? "true") === "true",
    require2fa: true,
    owner: {
      email,
      username: process.env.SEED_OWNER_USERNAME ?? null,
      password: password || undefined,
      name: process.env.SEED_OWNER_NAME ?? "Dr Khalid Siddig",
      weakAllowed: false,
      createOnly: true,
    },
    googlePlaceId: process.env.GOOGLE_PLACE_ID,
    ga4Id: process.env.NEXT_PUBLIC_GA4_ID,
    log: (...a: unknown[]) => console.log(...a),
  });
  console.log("live seed done");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => void db.$disconnect());
