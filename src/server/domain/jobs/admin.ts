import "server-only";
import { db } from "@/server/infra/db";
import { audit, type Actor } from "../audit";
import { assertCan } from "../staff/permissions";

export async function listJobs(actor: Actor) {
  assertCan(actor, "jobs.view");
  return db.job.findMany({
    where: {
      OR: [
        { status: { in: ["FAILED", "DEAD", "PENDING", "RUNNING"] } },
        { completedAt: { gte: new Date(Date.now() - 2 * 86_400_000) } },
      ],
    },
    orderBy: [{ runAt: "desc" }],
    take: 200,
    select: {
      id: true,
      type: true,
      status: true,
      attempts: true,
      maxAttempts: true,
      runAt: true,
      lastError: true,
      completedAt: true,
    },
  });
}

export async function retryJob(actor: Actor, id: string) {
  assertCan(actor, "jobs.view");
  await db.$transaction(async (tx) => {
    await tx.job.update({
      where: { id },
      data: { status: "PENDING", runAt: new Date(), attempts: 0, lastError: null },
    });
    await audit(tx, actor, "job.retry", {
      entityType: "Job",
      entityId: id,
      summary: "Retried a background job",
    });
  });
}
