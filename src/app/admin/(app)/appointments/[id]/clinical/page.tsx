import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { requireStaff } from "../../../../_lib/auth";
import { AdminHead } from "../../../../_lib/ui";
import { buildClinicalPacket } from "@/server/domain/clinical";
import { isDomainError } from "@/server/domain/errors";
import { FiledButton } from "./FiledButton";

export const metadata = { title: "Clinician view" };
export const dynamic = "force-dynamic";

/** Full registration + decrypted answers. Every open is audited ("questionnaire.view"). */
export default async function ClinicalView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor } = await requireStaff("clinical.view");
  let packet;
  try {
    packet = await buildClinicalPacket(actor, id, "view");
  } catch (e) {
    if (isDomainError(e) && e.code === "FORBIDDEN") forbidden();
    if (isDomainError(e)) notFound();
    throw e;
  }
  const pt = packet.patient;
  return (
    <>
      <AdminHead
        title={`${pt.firstName} ${pt.lastName}`}
        intro={`${packet.appointment.reference} · ${packet.appointment.startsAtLocal} · ${packet.appointment.service}`}
      >
        <Link className="btn ghost" href={`/admin/appointments/${id}`}>
          ← Appointment
        </Link>
        <form method="post" action={`/api/admin/clinical-export/${id}?format=pdf`}>
          <button className="btn" type="submit">
            Download for Socrates (PDF)
          </button>
        </form>
        <form method="post" action={`/api/admin/clinical-export/${id}?format=json`}>
          <button className="btn ghost" type="submit">
            JSON
          </button>
        </form>
        <FiledButton id={id} />
      </AdminHead>
      <p className="note">
        Confidential. Patient-reported information to help you prepare; it is not a triage result. This view
        is recorded in the audit log.
      </p>
      <div className="dash2">
        <div className="col">
          <div className="card kvcard">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Registration</h2>
            <dl className="kv">
              <dt>Name</dt>
              <dd>
                {pt.firstName} {pt.lastName}
                {pt.preferredName ? ` (prefers ${pt.preferredName})` : ""}
              </dd>
              <dt>Date of birth</dt>
              <dd>{pt.dateOfBirth}</dd>
              <dt>Sex at birth</dt>
              <dd>{pt.sexAtBirth.toLowerCase()}</dd>
              <dt>Mobile</dt>
              <dd>{pt.mobile}</dd>
              <dt>Email</dt>
              <dd>{pt.email}</dd>
              <dt>Address</dt>
              <dd>
                {pt.address} {pt.eircode}
              </dd>
              {pt.gp ? (
                <>
                  <dt>Registered GP</dt>
                  <dd>{pt.gp}</dd>
                </>
              ) : null}
              {pt.cover ? (
                <>
                  <dt>Cover</dt>
                  <dd>{pt.cover}</dd>
                </>
              ) : null}
              {pt.guardian ? (
                <>
                  <dt>Guardian</dt>
                  <dd>{pt.guardian}</dd>
                </>
              ) : null}
              {pt.emergencyContact ? (
                <>
                  <dt>Emergency contact</dt>
                  <dd>{pt.emergencyContact}</dd>
                </>
              ) : null}
              {pt.language ? (
                <>
                  <dt>Language</dt>
                  <dd>{pt.language}</dd>
                </>
              ) : null}
            </dl>
          </div>
          {packet.attachments.length ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Documents</h2>
              {packet.attachments.map((f) => (
                <p key={f.id} style={{ margin: "4px 0" }}>
                  <a href={`/api/admin/uploads/${f.id}`}>{f.fileName}</a>{" "}
                  <span className="small mut">({Math.round(f.sizeBytes / 1024)} KB)</span>
                </p>
              ))}
            </div>
          ) : null}
        </div>
        <div className="col">
          {packet.questionnaires.length ? (
            packet.questionnaires.map((q) => (
              <div className="card" key={q.key}>
                <h2 style={{ fontSize: "1.05rem" }}>
                  {q.title} <span className="small mut">v{q.version}</span>
                </h2>
                {q.flags.length ? (
                  <div className="alert red" style={{ marginTop: 8 }}>
                    <b>Safety messages shown to the patient:</b>
                    <ul style={{ margin: "4px 0 0" }}>
                      {q.flags.map((f, i) => (
                        <li key={i}>
                          <b>{f.label}</b> ({f.severity})
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <dl className="qa">
                  {q.items.map((i, k) => (
                    <div key={k}>
                      <dt>{i.label}</dt>
                      <dd>{i.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))
          ) : (
            <div className="card">
              <p className="mut">The patient has not completed the health questions.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
