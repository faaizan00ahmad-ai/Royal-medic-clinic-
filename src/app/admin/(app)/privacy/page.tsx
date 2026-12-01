import { revalidatePath } from "next/cache";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { runAdmin, str } from "../../_lib/action";
import {
  anonymisePatient,
  findPeople,
  listPrivacyRequests,
  logPrivacyRequest,
  setPrivacyRequestStatus,
} from "@/server/domain/privacy/admin";
import { retentionReviewList } from "@/server/domain/privacy";
import { dbDateToStr, fmtWhen } from "@/lib/time";

export const metadata = { title: "Privacy requests" };
export const dynamic = "force-dynamic";

async function logAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("privacy.manage", async ({ actor }) => {
    const type = str(f, "type") as "ACCESS" | "ERASURE" | "RECTIFICATION" | "RESTRICTION" | "OBJECTION";
    await logPrivacyRequest(actor, {
      type,
      requesterName: str(f, "name"),
      requesterEmail: str(f, "email"),
      notes: str(f, "notes"),
    });
    revalidatePath("/admin/privacy");
    return "Request logged. Reply within one month.";
  });
}
async function statusAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("privacy.manage", async ({ actor }) => {
    await setPrivacyRequestStatus(
      actor,
      str(f, "id"),
      str(f, "status") as "IN_PROGRESS" | "COMPLETED" | "REJECTED",
    );
    revalidatePath("/admin/privacy");
    return "Updated.";
  });
}
async function anonAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("privacy.manage", async ({ actor }) => {
    if (str(f, "confirm") !== "ANONYMISE") throw new Error("Type ANONYMISE to confirm.");
    await anonymisePatient(actor, str(f, "id"), str(f, "reason"));
    revalidatePath("/admin/privacy");
    return "Anonymised. Names and contact details were removed; appointment and payment records stay for accounts.";
  });
}

export default async function Privacy({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { actor } = await requireStaff("privacy.manage");
  const { q = "" } = await searchParams;
  const [requests, found, review] = await Promise.all([
    listPrivacyRequests(actor),
    findPeople(actor, q),
    retentionReviewList(),
  ]);
  return (
    <>
      <AdminHead
        title="Privacy requests"
        intro="Find everything held about a person, export it, or anonymise it. Every action is recorded in the audit log."
      />
      <p className="note">
        Medical records: the clinic may have to keep clinical records (Medical Council and indemnifier
        guidance). For erasure requests the data protection lead decides; you can restrict processing (log a
        Restriction request) instead of anonymising.
      </p>
      <div className="dash2">
        <div className="col">
          <div className="card">
            <form method="get" className="row">
              <label className="search" style={{ maxWidth: "none", flex: 1 }}>
                <span className="sr-only">Search</span>
                <input name="q" defaultValue={q} placeholder="Name, email or booking reference" />
              </label>
              <button className="btn ghost sm" type="submit">
                Find
              </button>
            </form>
            {found.patients.map((p) => (
              <div
                className="card"
                key={p.id}
                style={{ background: "#f7f8fb", boxShadow: "none", marginTop: 10 }}
              >
                <b>
                  {p.firstName} {p.lastName}
                </b>{" "}
                <small className="mut">
                  {dbDateToStr(p.dateOfBirth)} · {p.email}
                </small>
                <div className="actions" style={{ marginTop: 8 }}>
                  <form method="post" action={`/api/admin/export/subject-access?patient=${p.id}`}>
                    <button className="btn ghost sm" type="submit">
                      Download all data (zip)
                    </button>
                  </form>
                </div>
                <ActionForm action={anonAction} style={{ marginTop: 8 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <div className="row2">
                    <label className="field">
                      Reason / request reference
                      <input name="reason" required />
                    </label>
                    <label className="field">
                      Type ANONYMISE to confirm
                      <input name="confirm" required pattern="ANONYMISE" />
                    </label>
                  </div>
                  <Submit className="btn ghost sm danger">Anonymise this patient</Submit>
                </ActionForm>
              </div>
            ))}
            {found.enquiries.length ? (
              <p className="small mut" style={{ marginTop: 10 }}>
                Contact form messages:{" "}
                {found.enquiries.map((e) => `${e.name} (${e.email}, ${fmtWhen(e.createdAt)})`).join("; ")}.
                These are deleted automatically after 2 years.
              </p>
            ) : null}
            {q && !found.patients.length && !found.enquiries.length ? (
              <p className="mut">Nothing found.</p>
            ) : null}
          </div>
          {review.length ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem" }}>Due for retention review</h2>
              <p className="small mut">
                Records with no clinical contact for 8 years. Never deleted automatically: a doctor decides.
              </p>
              {review.map((p) => (
                <p key={p.id} className="small">
                  {p.firstName} {p.lastName} · last contact{" "}
                  {p.lastClinicalContactAt ? dbDateToStr(p.lastClinicalContactAt) : "unknown"}
                </p>
              ))}
            </div>
          ) : null}
        </div>
        <div className="col">
          <ActionForm action={logAction} className="card" resetOnSuccess>
            <h2 style={{ fontSize: "1.05rem" }}>Log a request</h2>
            <label className="field">
              Type
              <select name="type">
                <option value="ACCESS">Access (copy of data)</option>
                <option value="ERASURE">Erasure</option>
                <option value="RECTIFICATION">Correction</option>
                <option value="RESTRICTION">Restriction</option>
                <option value="OBJECTION">Objection</option>
              </select>
            </label>
            <label className="field">
              Requester name
              <input name="name" required />
            </label>
            <label className="field">
              Requester email
              <input name="email" type="email" required />
            </label>
            <label className="field">
              Notes (no health details)
              <textarea name="notes" rows={2} />
            </label>
            <Submit>Log request</Submit>
          </ActionForm>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Open requests</h2>
            {requests.map((r) => (
              <div key={r.id} className="li" style={{ cursor: "default", borderRadius: 18 }}>
                <span style={{ flex: 1 }}>
                  <b>
                    {r.type.toLowerCase()} · {r.requesterName}
                  </b>
                  <small>
                    Received {fmtWhen(r.receivedAt)} · due {dbDateToStr(r.dueAt)} ·{" "}
                    {r.status.toLowerCase().replace("_", " ")}
                  </small>
                </span>
                {r.status === "RECEIVED" || r.status === "IN_PROGRESS" ? (
                  <ActionForm action={statusAction} className="row">
                    <input type="hidden" name="id" value={r.id} />
                    <select name="status" className="sel2" aria-label="Status" defaultValue="COMPLETED">
                      <option value="IN_PROGRESS">In progress</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="REJECTED">Rejected</option>
                    </select>
                    <Submit className="btn ghost sm">Update</Submit>
                  </ActionForm>
                ) : null}
              </div>
            ))}
            {!requests.length ? <p className="mut small">No requests logged.</p> : null}
          </div>
        </div>
      </div>
    </>
  );
}
