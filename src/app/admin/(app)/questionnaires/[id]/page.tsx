import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { requireStaff } from "../../../_lib/auth";
import { AdminHead } from "../../../_lib/ui";
import { ActionForm, Submit } from "../../../_lib/ActionForm";
import { getDraftView, listQuestionnaires, redFlagMessagesOn } from "@/server/domain/questionnaires/builder";
import { listServicesForAdmin } from "@/server/domain/admin-catalogue";
import { can } from "@/server/domain/staff/permissions";
import { isDomainError } from "@/server/domain/errors";
import { getLocation } from "@/server/domain/content";
import { publishAction, safetyAction, servicesAction } from "../actions";
import { Builder } from "./Builder";

export const metadata = { title: "Edit questionnaire" };
export const dynamic = "force-dynamic";

export default async function EditQuestionnaire({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, user } = await requireStaff();
  if (!can(user, "questionnaires.manage") && !can(user, "questionnaires.approve")) forbidden();
  const q = (await listQuestionnaires(actor)).find((x) => x.id === id);
  if (!q) notFound();
  const draft = await getDraftView(actor, id).catch((e: unknown) => {
    if (isDomainError(e)) notFound();
    throw e;
  });
  const manage = can(user, "questionnaires.manage");
  const services = manage ? await listServicesForAdmin(actor) : [];
  const assigned = new Set(q.services.map((s) => s.service.id));
  const loc = await getLocation();
  const safetyOn = await redFlagMessagesOn(q.key);
  return (
    <>
      <AdminHead
        title={q.title}
        intro={
          draft.versionId
            ? `Editing draft version ${draft.version}. Patients keep seeing the published version until you publish.`
            : `No open draft. Your first save creates draft version ${draft.version}; patients keep seeing the published version until you publish.`
        }
      >
        <Link className="btn ghost" href="/admin/questionnaires">
          ← All questionnaires
        </Link>
      </AdminHead>
      <Builder
        questionnaireId={q.id}
        versionId={draft.versionId}
        initial={draft.content}
        canEdit={manage}
        clinicPhone={loc.phones[0] ?? ""}
      />
      {manage ? (
        <ActionForm action={safetyAction} className="card" style={{ marginTop: 18 }}>
          <input type="hidden" name="id" value={q.id} />
          <h2 style={{ fontSize: "1.05rem" }}>Safety messages</h2>
          <label className="chk">
            <input type="checkbox" name="on" defaultChecked={safetyOn} /> Show a safety message (call 112/999
            or the clinic) when a patient gives a red-flag answer
          </label>
          <p className="small mut">
            The message never blocks the booking, never scores and never suggests a diagnosis. Dr Khalid to
            confirm when approving the wording.
          </p>
          <Submit className="btn sm">Save</Submit>
        </ActionForm>
      ) : null}
      <div className="dash2" style={{ marginTop: 18 }}>
        {can(user, "questionnaires.approve") && draft.versionId ? (
          <ActionForm action={publishAction} className="card">
            <input type="hidden" name="versionId" value={draft.versionId} />
            <h2 style={{ fontSize: "1.05rem" }}>Publish</h2>
            <p className="small mut">
              Save the draft first. Publishing replaces the current version for new bookings.
            </p>
            <label className="chk">
              <input type="checkbox" name="approved" required /> I have reviewed and approve this wording as
              clinically appropriate. It is patient intake, not triage or diagnosis.
            </label>
            <Submit>Publish version {draft.version}</Submit>
          </ActionForm>
        ) : (
          <p className="note">
            {draft.versionId
              ? "A doctor or the owner must approve and publish changes."
              : "Nothing to publish: save a change to create a draft first."}
          </p>
        )}
        {manage && !q.isGeneral ? (
          <ActionForm action={servicesAction} className="card">
            <input type="hidden" name="id" value={q.id} />
            <h2 style={{ fontSize: "1.05rem" }}>Shown for these services</h2>
            {services.map((s) => (
              <label className="chk" key={s.id}>
                <input type="checkbox" name="serviceIds" value={s.id} defaultChecked={assigned.has(s.id)} />{" "}
                {s.name}
              </label>
            ))}
            <Submit className="btn sm">Save services</Submit>
          </ActionForm>
        ) : null}
      </div>
    </>
  );
}
