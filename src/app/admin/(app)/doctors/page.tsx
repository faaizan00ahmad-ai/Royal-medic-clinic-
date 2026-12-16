import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listDoctorsForAdmin } from "@/server/domain/admin-catalogue";
import { saveDoctorAction } from "../hours/actions";

export const metadata = { title: "Doctors" };

type Doc = Awaited<ReturnType<typeof listDoctorsForAdmin>>[number];

function DoctorForm({ d, ownOnly }: { d: Doc | null; ownOnly: boolean }) {
  return (
    <ActionForm action={saveDoctorAction} className="card" resetOnSuccess={!d}>
      <input type="hidden" name="id" value={d?.id ?? ""} />
      <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>{d ? d.name : "Add a doctor"}</h2>
      <div className="formgrid">
        <label className="field">
          Name
          <input name="name" defaultValue={d?.name ?? ""} required readOnly={ownOnly} />
        </label>
        <label className="field">
          Title
          <input name="title" defaultValue={d?.title ?? "General Practitioner"} readOnly={ownOnly} />
        </label>
        <label className="field">
          Medical Council registration no.
          <span className="hint">Shown with the doctor&apos;s name (Guide clause 60.4)</span>
          <input name="imcNumber" inputMode="numeric" defaultValue={d?.imcNumber ?? ""} readOnly={ownOnly} />
        </label>
        <label className="field">
          Years of experience
          <input
            name="yearsExperience"
            type="number"
            min={0}
            defaultValue={d?.yearsExperience ?? ""}
            readOnly={ownOnly}
          />
        </label>
      </div>
      <label className="field">
        Qualifications
        <input name="qualifications" defaultValue={d?.qualifications ?? ""} />
      </label>
      <label className="field">
        Bio
        <textarea name="bio" rows={3} defaultValue={d?.bio ?? ""} />
      </label>
      <label className="field">
        Areas of interest (comma separated)
        <input name="expertise" defaultValue={d?.expertise.join(", ") ?? ""} />
      </label>
      <div className="photofield">
        {d?.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of a pasted link
          <img src={d.photoUrl} alt="" width={64} height={64} />
        ) : (
          <span className="avatar" aria-hidden="true">
            {(d?.name ?? "?").replace(/^Dr\.?\s+/i, "").slice(0, 1)}
          </span>
        )}
        <label className="field" style={{ flex: 1 }}>
          Photo link (optional)
          <span className="hint">
            A friendly head-and-shoulders photo builds trust. Square, at least 400 × 400 pixels, starting
            https://
          </span>
          <input name="photoUrl" defaultValue={d?.photoUrl ?? ""} readOnly={ownOnly} inputMode="url" />
        </label>
      </div>
      {!ownOnly ? (
        <>
          <label className="chk">
            <input type="checkbox" name="showOnSite" defaultChecked={d?.showOnSite ?? true} /> Show on the
            website
          </label>
          <label className="chk">
            <input type="checkbox" name="bookableOnline" defaultChecked={d?.bookableOnline ?? true} />{" "}
            Bookable online
          </label>
          <input type="hidden" name="sort" value={d?.sort ?? 0} />
        </>
      ) : (
        <>
          <input type="hidden" name="showOnSite" value={d?.showOnSite ? "on" : ""} />
          <input type="hidden" name="bookableOnline" value={d?.bookableOnline ? "on" : ""} />
        </>
      )}
      <Submit>{d ? "Save" : "Add doctor"}</Submit>
    </ActionForm>
  );
}

export default async function Doctors() {
  const { actor, user } = await requireStaff("hours.manage");
  const doctors = await listDoctorsForAdmin(actor);
  const own = user.role === "DOCTOR";
  const list = own ? doctors.filter((d) => d.id === user.doctorId) : doctors;
  return (
    <>
      <AdminHead
        title="Doctors"
        intro="Profiles on the website. With two or more bookable doctors, patients can choose a doctor or “any available doctor”."
      />
      <div className="dash2">
        <div className="col">
          {list.map((d) => (
            <DoctorForm key={d.id} d={d} ownOnly={own} />
          ))}
        </div>
        <div className="col">{!own ? <DoctorForm d={null} ownOnly={false} /> : null}</div>
      </div>
    </>
  );
}
