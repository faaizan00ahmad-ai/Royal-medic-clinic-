import "server-only";
import { unstable_rethrow } from "next/navigation";
import { isDomainError } from "@/server/domain/errors";
import type { Permission } from "@/server/domain/staff/permissions";
import { log } from "@/server/infra/logger";
import { retryFailedRevalidations, takeFailedRevalidations } from "@/server/infra/cache";
import { ZodError } from "zod";
import { errorCopy, type ActionResult } from "@/lib/errors";
import { friendlyMessage } from "@/lib/schemas/patient";
import { staffOrNull, type StaffContext } from "./auth";

/** Run an admin mutation with auth + permission + uniform error mapping. */
export async function runAdmin<T = null>(
  perm: Permission,
  fn: (ctx: StaffContext) => Promise<T>,
): Promise<ActionResult<T>> {
  const ctx = await staffOrNull(perm);
  if (!ctx) return { ok: false, error: "FORBIDDEN", message: errorCopy("FORBIDDEN") };
  try {
    const data = await fn(ctx);
    // D-30: if the public site could not be refreshed, retry once and say so honestly.
    const failed = takeFailedRevalidations();
    if (failed.length && !retryFailedRevalidations(failed)) {
      log.warn("admin.revalidate_pending", { tags: failed });
      const note = "Saved. The website may take up to 5 minutes to update.";
      return { ok: true, data: (typeof data === "string" ? `${data} ${note}` : note) as T };
    }
    return { ok: true, data };
  } catch (e) {
    unstable_rethrow(e); // let redirect()/notFound() through
    if (isDomainError(e))
      return {
        ok: false,
        error: e.code,
        message: e.message && e.message !== e.code ? e.message : errorCopy(e.code),
        fields: e.fields,
      };
    if (e instanceof ZodError)
      return {
        ok: false,
        error: "VALIDATION",
        message: e.issues[0] ? friendlyMessage(e.issues[0]) : errorCopy("VALIDATION"),
        fields: Object.fromEntries(e.issues.map((i) => [i.path.join("."), friendlyMessage(i)])),
      };
    log.error("admin.action_failed", { err: e });
    return { ok: false, error: "UNKNOWN", message: errorCopy("UNKNOWN") };
  }
}

export const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};
export const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";
export const int = (f: FormData, k: string) => {
  const n = Number(str(f, k));
  return Number.isFinite(n) ? Math.round(n) : NaN;
};
