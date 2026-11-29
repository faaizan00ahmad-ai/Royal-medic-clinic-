import "server-only";
import { safeEqual } from "@/server/infra/crypto";

/** Cron routes require `Authorization: Bearer ${CRON_SECRET}` (Vercel sends it automatically). */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`);
}
