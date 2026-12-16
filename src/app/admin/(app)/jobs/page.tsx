import { revalidatePath } from "next/cache";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { runAdmin, str } from "../../_lib/action";
import { listJobs, retryJob } from "@/server/domain/jobs/admin";
import { fmtWhen } from "@/lib/time";

export const metadata = { title: "Background jobs" };

async function retry(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("jobs.view", async ({ actor }) => {
    await retryJob(actor, str(f, "id"));
    revalidatePath("/admin/jobs");
    return "Queued again.";
  });
}

export default async function Jobs() {
  const { actor } = await requireStaff("jobs.view");
  const jobs = await listJobs(actor);
  return (
    <>
      <AdminHead
        title="Background jobs"
        intro="Emails, reminders and refunds are sent by background jobs. Failed jobs retry automatically; dead ones need a look."
      />
      {(() => {
        const dead = jobs.filter((j) => j.status === "DEAD").length;
        const failing = jobs.filter((j) => j.status === "FAILED").length;
        const waiting = jobs.filter((j) => j.status === "PENDING").length;
        const last = jobs
          .filter((j) => j.completedAt)
          .sort((a, b) => b.completedAt!.getTime() - a.completedAt!.getTime())[0];
        const ok = !dead && !failing;
        return (
          <div className={`jobhealth ${ok ? "ok" : "bad"}`} role="status">
            <b>{ok ? "✓ Background jobs are healthy" : "⚠ Some jobs need attention"}</b>
            <span>
              {last ? `Last finished ${fmtWhen(last.completedAt!)}` : "No finished jobs yet"} · {waiting}{" "}
              waiting
              {failing ? ` · ${failing} retrying` : ""}
              {dead ? ` · ${dead} stopped (use Retry)` : ""}
            </span>
          </div>
        );
      })()}
      <div className="tablewrap stack">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Status</th>
              <th>Attempts</th>
              <th>Run at</th>
              <th>Last error</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id}>
                <td>{j.type}</td>
                <td>
                  <span
                    className={`pill ${j.status === "SUCCEEDED" ? "ok" : j.status === "DEAD" ? "bad" : j.status === "FAILED" ? "warn" : "grey"}`}
                  >
                    {j.status.toLowerCase()}
                  </span>
                </td>
                <td>
                  {j.attempts}/{j.maxAttempts}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>{fmtWhen(j.runAt)}</td>
                <td className="small">{j.lastError ?? ""}</td>
                <td>
                  {j.status === "DEAD" || j.status === "FAILED" ? (
                    <ActionForm action={retry}>
                      <input type="hidden" name="id" value={j.id} />
                      <Submit className="btn ghost sm">Retry</Submit>
                    </ActionForm>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
