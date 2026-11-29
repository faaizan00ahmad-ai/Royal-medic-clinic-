import "server-only";
/** Binds job types to domain handlers and exposes the runner to routes/actions. */
import { runDue, type JobHandlers } from "@/server/infra/jobs";
import { flag, env } from "@/server/infra/env";
import { db } from "@/server/infra/db";
import { log } from "@/server/infra/logger";
import { handleEmailJob, handleReminderJob } from "../notifications";
import { handleRefundJob, reconcileStaleCheckouts, handleReconcileJob } from "../payments";
import { expireStaleHolds } from "../booking/holds";
import { runRetention } from "../privacy/retention";
import { refreshReviews } from "../content/reviews";

const handlers: JobHandlers = {
  "email.send": handleEmailJob,
  "reminder.send": handleReminderJob,
  "payment.refund": handleRefundJob,
  "payment.reconcile": handleReconcileJob,
};

export async function runDueJobs(limit = 10) {
  return runDue(handlers, { limit });
}

/** Called via after() once a response is sent, so emails go out ~1 s after an action. */
export async function kickJobs(): Promise<void> {
  // DEV_INLINE_JOBS=false disables the inline kick (cron only), e.g. to test the cron path.
  if (process.env.DEV_INLINE_JOBS !== undefined && !flag(env().DEV_INLINE_JOBS)) return;
  try {
    await runDue(handlers, { limit: 10 });
  } catch (e) {
    log.warn("jobs.kick_failed", { err: e });
  }
}

/** Every minute (Vercel Cron): drain jobs, expire holds, reconcile stale checkouts. */
export async function cronTick() {
  const expired = await expireStaleHolds();
  const reconciled = await reconcileStaleCheckouts();
  const jobs = await runDue(handlers, { limit: 50 });
  return { expired, reconciled, ...jobs };
}

/** Daily: retention, purge short-lived rows, reviews refresh. */
export async function cronDaily() {
  const cutoff = new Date(Date.now() - 2 * 86_400_000);
  const [sessions, otps, limits] = await Promise.all([
    db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] } }),
    db.contactOtp.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    db.rateLimit.deleteMany({ where: { windowStart: { lt: cutoff } } }),
  ]);
  const retention = await runRetention();
  const reviews = await refreshReviews().catch((e: unknown) => {
    log.warn("reviews.refresh_failed", { err: e });
    return { ok: false };
  });
  return { sessions: sessions.count, otps: otps.count, rateLimits: limits.count, retention, reviews };
}
