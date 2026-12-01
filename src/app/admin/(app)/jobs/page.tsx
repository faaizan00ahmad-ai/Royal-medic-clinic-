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
      <div className="tablewrap">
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
