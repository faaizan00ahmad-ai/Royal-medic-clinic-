import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Pool size. Vercel functions use 1 (Supabase pooler does the fan-out). DB_POOL_MAX overrides:
 * set it to 1 for the local PGlite database, which is a single Postgres session and mixes up
 * concurrent extended-protocol queries from several connections under load (V-9 burst test).
 */
function poolMax(): number {
  const n = Number(process.env.DB_POOL_MAX);
  if (Number.isInteger(n) && n > 0 && n <= 50) return n;
  return process.env.VERCEL ? 1 : 10;
}

function create(): PrismaClient {
  const connectionString =
    process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable";
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: poolMax() }),
  });
}

export const db: PrismaClient = g.prisma ?? create();
if (process.env.NODE_ENV !== "production") g.prisma = db;

export type Db = PrismaClient;
/** Interactive transaction client type. */
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export { Prisma } from "@/generated/prisma/client";
