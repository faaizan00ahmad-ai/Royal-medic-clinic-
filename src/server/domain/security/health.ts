import "server-only";
import { db } from "@/server/infra/db";

export async function dbHealthy(): Promise<boolean> {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
