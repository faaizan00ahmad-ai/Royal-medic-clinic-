import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "../../../_lib/auth";
import { AdminHead, StatusBadge } from "../../../_lib/ui";
import { ActionForm, Submit } from "../../../_lib/ActionForm";
import { runAdmin, str } from "../../../_lib/action";
import { DemographicsSchema, getPatientForStaff, updateDemographics } from "@/server/domain/patients/admin";
import { can } from "@/server/domain/staff/permissions";
import { isDomainError } from "@/server/domain/errors";
import { dbDateToStr, fmtWhen } from "@/lib/time";

export const metadata = { title: "Patient" };

async function saveAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("patients.edit", async ({ actor }) => {
    const id = str(f, "id");
    await updateDemographics(
      actor,
      id,
      DemographicsSchema.parse({
        mobile: str(f, "mobile"),
        email: str(f, "email"),
        addressLine1: str(f, "addressLine1"),
        addressLine2: str(f, "addressLine2"),
        town: str(f, "town"),
        eircode: str(f, "eircode"),
        gpName: str(f, "gpName"),
        gpPractice: str(f, "gpPractice"),
      }),
    );
    revalidatePath(`/admin/patients/${id}`);
    return "Saved.";
  });
}

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { actor, user } = await requireStaff("patients.view");
  const p = await getPatientForStaff(actor, id).catch((e: unknown) => {
    if (isDomainError(e)) notFound();
    throw e;
  });
  return (
    <>
      <AdminHead
        title={`${p.firstName} ${p.lastName}`}
        intro={`Born ${dbDateToStr(p.dateOfBirth)} · ${p.sexAtBirth.toLowerCase()}${p.anonymisedAt ? " · anonymised" : ""}`}
      >
        <Link className="btn ghost" href="/admin/patients">
          ← Patients
        </Link>
      </AdminHead>
      <div className="dash2">
        <div className="col">
          {can(user, "patients.edit") && !p.anonymisedAt ? (
            <ActionForm action={saveAction} className="card">
              <input type="hidden" name="id" value={p.id} />
              <h2 style={{ fontSize: "1.05rem" }}>Contact details</h2>
              <div className="formgrid">
                <label className="field">
                  Mobile
                  <input name="mobile" defaultValue={p.mobile} required />
                </label>
                <label className="field">
                  Email
                  <input name="email" type="email" defaultValue={p.email} />
                </label>
                <label className="field">
                  Address line 1
                  <input name="addressLine1" defaultValue={p.addressLine1} />
                </label>
                <label className="field">
                  Address line 2
                  <input name="addressLine2" defaultValue={p.addressLine2 ?? ""} />
                </label>
                <label className="field">
                  Town
                  <input name="town" defaultValue={p.town} />
                </label>
                <label className="field">
                  Eircode
                  <input name="eircode" defaultValue={p.eircode} />
                </label>
                <label className="field">
                  GP name
                  <input name="gpName" defaultValue={p.gpName ?? ""} />
                </label>
                <label className="field">
                  GP practice
                  <input name="gpPractice" defaultValue={p.gpPractice ?? ""} />
                </label>
              </div>
              <Submit>Save</Submit>
            </ActionForm>
          ) : null}
        </div>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Appointments</h2>
            {p.appointments.map((a) => (
              <Link key={a.id} className="li" href={`/admin/appointments/${a.id}`}>
                <span>
                  <b>{a.serviceName}</b>
                  <small>
                    {fmtWhen(a.startsAt)} · {a.reference}
                  </small>
                </span>
                <span className="r">
                  <StatusBadge status={a.status} />
                </span>
              </Link>
            ))}
            {!p.appointments.length ? <p className="mut small">None.</p> : null}
          </div>
        </div>
      </div>
    </>
  );
}
