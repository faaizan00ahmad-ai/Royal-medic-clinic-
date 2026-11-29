import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };

function create(): PrismaClient {
  const connectionString =
    process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable";
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: process.env.VERCEL ? 1 : 10 }),
  });
}

export const db: PrismaClient = g.prisma ?? create();
if (process.env.NODE_ENV !== "production") g.prisma = db;

export type Db = PrismaClient;
/** Interactive transaction client type. */
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export { Prisma } from "@/generated/prisma/client";
