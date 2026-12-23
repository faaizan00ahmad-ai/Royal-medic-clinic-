import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { isDemo } from "./demo";

const g = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Pool size. Vercel functions use 5: Fluid compute serves several requests per instance and pages run
 * their queries in parallel, so a single connection queued them all (slow pages). The database's own
 * pooler (Neon / Supabase PgBouncer) does the fan-out to Postgres. DB_POOL_MAX overrides:
 * set it to 1 for the local PGlite database, which is a single Postgres session and mixes up
 * concurrent extended-protocol queries from several connections under load (V-9 burst test).
 */
function poolMax(): number {
  const n = Number(process.env.DB_POOL_MAX);
  if (Number.isInteger(n) && n > 0 && n <= 50) return n;
  return process.env.VERCEL ? 5 : 10;
}

function create(demoUrl?: string): PrismaClient {
  const connectionString =
    demoUrl ??
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable";
  return new PrismaClient({
    // The demo's embedded PGlite is a single Postgres session: one pooled connection.
    adapter: new PrismaPg({ connectionString, max: demoUrl ? 1 : poolMax() }),
  });
}

// CLIENT DEMO: start the embedded database (migrate + seed) before the client is created.
// With DATABASE_URL set (e.g. Neon connected on Vercel) the demo uses that shared database instead,
// so every server instance sees the same logins and bookings.
const demoUrl =
  isDemo() && !process.env.DATABASE_URL && !g.prisma
    ? (await (await import("./demoDb")).ensureDemoDatabase()).url
    : undefined;

export const db: PrismaClient = g.prisma ?? create(demoUrl);
if (process.env.NODE_ENV !== "production" || isDemo()) g.prisma = db;

export type Db = PrismaClient;
/** Interactive transaction client type. */
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export { Prisma } from "@/generated/prisma/client";
