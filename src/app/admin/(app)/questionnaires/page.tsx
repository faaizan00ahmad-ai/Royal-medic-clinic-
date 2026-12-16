import Link from "next/link";
import { forbidden } from "next/navigation";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listQuestionnaires } from "@/server/domain/questionnaires/builder";
import { can } from "@/server/domain/staff/permissions";
import { showUnapproved } from "@/server/domain/questionnaires/resolve";
import { approveAction, createAction, toggleAction } from "./actions";

export const metadata = { title: "Questionnaires" };

export default async function Questionnaires() {
  const { actor, user } = await requireStaff();
  if (!can(user, "questionnaires.manage") && !can(user, "questionnaires.approve")) forbidden();
  const list = await listQuestionnaires(actor);
  const manage = can(user, "questionnaires.manage");
  return (
    <>
      <AdminHead
        title="Questionnaires"
        intro="The health questions patients answer when booking. Create, edit, activate or deactivate them without a developer."
      />
      <p className="note">
        Patients see the latest <b>published and clinically approved</b> version. Published versions never
        change, so past answers keep the wording the patient saw.
        {showUnapproved() ? " (Development mode: unapproved draft wording is also shown to patients.)" : ""}
      </p>
      {(() => {
        const waiting = list.filter((q) =>
          q.versions.some((v) => v.status === "PUBLISHED" && !v.clinicalApprovedAt),
        ).length;
        return waiting ? (
          <p className="alert" role="status">
            <b>{waiting}</b> questionnaire{waiting === 1 ? "" : "s"} still need a doctor to approve the
            wording.
          </p>
        ) : null;
      })()}
      <div className="dash2">
        <div className="col">
          {list.map((q) => {
            const pub = q.versions.find((v) => v.status === "PUBLISHED");
            const draft = q.versions.find((v) => v.status === "DRAFT");
            return (
              <div className="card" key={q.id}>
                <div className="cardhead">
                  <div>
                    <b>{q.title}</b>
                    <br />
                    <small className="mut">
                      {q.isGeneral
                        ? "General (every service that asks it)"
                        : q.services.map((s) => s.service.name).join(", ") || "Not assigned to a service"}
                    </small>
                  </div>
                  <span className="row" style={{ gap: 6 }}>
                    {!q.active ? <span className="pill grey">Inactive</span> : null}
                    {pub ? (
                      <span className={`pill ${pub.clinicalApprovedAt ? "ok" : "warn"}`}>
                        v{pub.version} {pub.clinicalApprovedAt ? "approved" : "not approved"}
                      </span>
                    ) : (
                      <span className="pill warn">Not published</span>
                    )}
                    {draft ? <span className="pill grey">Draft v{draft.version}</span> : null}
                  </span>
                </div>
                <div className="actions">
                  <Link className="btn ghost sm" href={`/admin/questionnaires/${q.id}`}>
                    {manage ? "Edit" : "Review"}
                  </Link>
                  {q.services[0] ? (
                    <a
                      className="btn ghost sm"
                      href={`/book?route=web&service=${q.services[0].service.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Preview as patient ↗
                    </a>
                  ) : null}
                  {pub && !pub.clinicalApprovedAt && can(user, "questionnaires.approve") ? (
                    <ActionForm
                      action={approveAction}
                      className="inline"
                      confirm="Approve this wording as clinically appropriate?"
                    >
                      <input type="hidden" name="versionId" value={pub.id} />
                      <Submit className="btn ghost sm">Approve wording</Submit>
                    </ActionForm>
                  ) : null}
                  {manage ? (
                    <ActionForm action={toggleAction} className="inline">
                      <input type="hidden" name="id" value={q.id} />
                      <input type="hidden" name="active" value={q.active ? "0" : "1"} />
                      <Submit className="btn ghost sm">{q.active ? "Deactivate" : "Activate"}</Submit>
                    </ActionForm>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        <div className="col">
          {manage ? (
            <ActionForm action={createAction} className="card">
              <h2 style={{ fontSize: "1.05rem" }}>New questionnaire</h2>
              <label className="field">
                Title
                <input name="title" required minLength={3} />
              </label>
              <Submit>Create</Submit>
            </ActionForm>
          ) : null}
        </div>
      </div>
    </>
  );
}
