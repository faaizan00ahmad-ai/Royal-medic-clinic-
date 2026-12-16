import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listDoctorsForAdmin, listExtraSessions, listHours } from "@/server/domain/admin-catalogue";
import { dbDateToStr, fmtDateStr, minutesToHHMM, todayLocal } from "@/lib/time";
import { addExtraAction, deleteExtraAction, saveHoursAction } from "./actions";
import { HoursEditor } from "./HoursEditor";

export const metadata = { title: "Hours" };

async function weekText(doctorId: string | null): Promise<Record<number, string>> {
  const rows = await listHours(doctorId);
  return Object.fromEntries(
    [0, 1, 2, 3, 4, 5, 6].map((d) => [
      d,
      rows
        .filter((r) => r.weekday === d)
        .map((r) => `${minutesToHHMM(r.startMin)}-${minutesToHHMM(r.endMin)}`)
        .join(", "),
    ]),
  );
}

async function HoursForm({
  doctorId,
  title,
  intro,
  copyFrom,
}: {
  doctorId: string | null;
  title: string;
  intro: string;
  copyFrom?: { label: string; doctorId: string };
}) {
  const initial = await weekText(doctorId);
  const copy = copyFrom ? { label: copyFrom.label, week: await weekText(copyFrom.doctorId) } : undefined;
  return (
    <div className="card">
      <h2 style={{ fontSize: "1.05rem" }}>{title}</h2>
      <p className="small mut">{intro}</p>
      <ActionForm action={saveHoursAction}>
        <input type="hidden" name="doctorId" value={doctorId ?? ""} />
        <HoursEditor initial={initial} copyFrom={copy} />
        <Submit>Save hours</Submit>
      </ActionForm>
    </div>
  );
}

export default async function Hours() {
  const { actor, user } = await requireStaff("hours.manage");
  const doctors = (await listDoctorsForAdmin(actor)).filter(
    (d) => user.role !== "DOCTOR" || d.id === user.doctorId,
  );
  const extras = await listExtraSessions(actor);
  return (
    <>
      <AdminHead
        title="Hours"
        intro="Patients only ever see free times inside these hours. Switch a day on, then pick the start and end times."
      />
      <div className="dash2">
        <div className="col">
          {doctors.map((d) => (
            <HoursForm
              key={d.id}
              doctorId={d.id}
              title={`${d.name}: bookable hours`}
              intro="These hours create the appointment slots."
            />
          ))}
        </div>
        <div className="col">
          {user.role !== "DOCTOR" ? (
            <HoursForm
              doctorId={null}
              title="Clinic opening hours (shown on the website)"
              intro="Display only: shown on Home, Contact and in Google structured data."
              copyFrom={
                doctors[0]
                  ? { label: `${doctors[0].name}'s bookable hours`, doctorId: doctors[0].id }
                  : undefined
              }
            />
          ) : null}
          <div className="card">
            <h2 style={{ fontSize: "1.05rem" }}>Extra sessions</h2>
            <p className="small mut">
              One-off sessions on days the clinic is normally closed. They appear in online booking only.
            </p>
            <ActionForm action={addExtraAction} resetOnSuccess>
              <div className="formgrid">
                <label className="field">
                  Doctor
                  <select name="doctorId">
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Date
                  <input type="date" name="date" min={todayLocal(new Date())} required />
                </label>
                <label className="field">
                  From
                  <input type="time" name="start" step={900} required />
                </label>
                <label className="field">
                  To
                  <input type="time" name="end" step={900} required />
                </label>
              </div>
              <Submit className="btn ghost sm">Add session</Submit>
            </ActionForm>
            {extras.map((e) => (
              <ActionForm
                key={e.id}
                action={deleteExtraAction}
                className="li"
                style={{ cursor: "default", marginTop: 8 }}
              >
                <input type="hidden" name="id" value={e.id} />
                <span>
                  <b>
                    {fmtDateStr(dbDateToStr(e.date))} {minutesToHHMM(e.startMin)}–{minutesToHHMM(e.endMin)}
                  </b>
                  <small>{e.doctor.name}</small>
                </span>
                <Submit className="btn ghost sm">Remove</Submit>
              </ActionForm>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
