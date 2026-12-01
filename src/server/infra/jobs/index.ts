import "server-only";
import { randomUUID } from "node:crypto";
import { db, type Tx, type Prisma } from "../db";
import { log } from "../logger";

/**
 * Durable job outbox (architecture.md §7.1). `enqueue` runs INSIDE the business
 * transaction; `runDue` claims jobs with FOR UPDATE SKIP LOCKED and dispatches to
 * handlers supplied by the domain layer (so infra never imports domain code).
 */
export interface JobInput {
  type: string;
  payload: Record<string, unknown>; // ids only, never health data
  runAt?: Date;
  idempotencyKey?: string;
  maxAttempts?: number;
}

export async function enqueue(tx: Tx | typeof db, jobs: JobInput | JobInput[]): Promise<void> {
  const list = Array.isArray(jobs) ? jobs : [jobs];
  if (!list.length) return;
  await tx.job.createMany({
    data: list.map((j) => ({
      type: j.type,
      payload: j.payload as Prisma.InputJsonValue,
      runAt: j.runAt ?? new Date(),
      idempotencyKey: j.idempotencyKey ?? null,
      maxAttempts: j.maxAttempts ?? 8,
    })),
    skipDuplicates: true,
  });
}

/** Cancel pending jobs whose idempotency key starts with a prefix (e.g. reminders). */
export async function cancelByPrefix(tx: Tx | typeof db, prefix: string): Promise<void> {
  await tx.job.updateMany({
    where: { idempotencyKey: { startsWith: prefix }, status: { in: ["PENDING", "FAILED"] } },
    data: { status: "CANCELLED" },
  });
}

export type JobHandler = (
  payload: Record<string, unknown>,
  job: { id: string; attempts: number },
) => Promise<void>;
export type JobHandlers = Record<string, JobHandler>;

const BACKOFF_MIN = [1, 2, 5, 15, 30, 60, 120, 240];

interface ClaimedJob {
  id: string;
  type: string;
  payload: Prisma.JsonValue;
  attempts: number;
  maxAttempts: number;
}

export async function runDue(
  handlers: JobHandlers,
  opts: { limit?: number } = {},
): Promise<{ ran: number; failed: number }> {
  const limit = opts.limit ?? 10;
  const worker = randomUUID();
  // Re-queue jobs stuck in RUNNING (crashed worker) for > 5 minutes.
  await db.job.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - 5 * 60_000) } },
    data: { status: "FAILED", lockedAt: null, lockedBy: null },
  });
  const claimed = await db.$queryRaw<ClaimedJob[]>`
    UPDATE "Job" SET status = 'RUNNING', "lockedAt" = now(), "lockedBy" = ${worker}, attempts = attempts + 1
    WHERE id IN (
      SELECT id FROM "Job" WHERE status IN ('PENDING', 'FAILED') AND "runAt" <= now()
      ORDER BY "runAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    RETURNING id, type, payload, attempts, "maxAttempts"`;
  let failed = 0;
  for (const job of claimed) {
    const handler = handlers[job.type];
    try {
      if (!handler) throw new Error(`No handler for job type ${job.type}`);
      await handler((job.payload ?? {}) as Record<string, unknown>, { id: job.id, attempts: job.attempts });
      await db.job.update({
        where: { id: job.id },
        data: { status: "SUCCEEDED", completedAt: new Date(), lockedAt: null },
      });
    } catch (e) {
      failed++;
      const dead = job.attempts >= job.maxAttempts;
      const delay = BACKOFF_MIN[Math.min(job.attempts - 1, BACKOFF_MIN.length - 1)] ?? 240;
      await db.job.update({
        where: { id: job.id },
        data: {
          status: dead ? "DEAD" : "FAILED",
          lastError: (e instanceof Error ? e.message : String(e)).slice(0, 500),
          runAt: new Date(Date.now() + delay * 60_000),
          lockedAt: null,
          lockedBy: null,
        },
      });
      log.warn("job.failed", { jobId: job.id, type: job.type, attempts: job.attempts, dead, err: e });
    }
  }
  return { ran: claimed.length, failed };
}
