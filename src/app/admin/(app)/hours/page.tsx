import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listDoctorsForAdmin, listExtraSessions, listHours } from "@/server/domain/admin-catalogue";
import { dbDateToStr, fmtDateStr, minutesToHHMM, todayLocal } from "@/lib/time";
import { addExtraAction, deleteExtraAction, saveHoursAction } from "./actions";

export const metadata = { title: "Hours" };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

async function HoursForm({
  doctorId,
  title,
  intro,
}: {
  doctorId: string | null;
  title: string;
  intro: string;
}) {
  const rows = await listHours(doctorId);
  const text = (d: number) =>
    rows
      .filter((r) => r.weekday === d)
      .map((r) => `${minutesToHHMM(r.startMin)}-${minutesToHHMM(r.endMin)}`)
      .join(", ");
  return (
    <div className="card">
      <h2 style={{ fontSize: "1.05rem" }}>{title}</h2>
      <p className="small mut">{intro}</p>
      <ActionForm action={saveHoursAction}>
        <input type="hidden" name="doctorId" value={doctorId ?? ""} />
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <label
            className="field"
            key={d}
            style={{ display: "grid", gridTemplateColumns: "110px 1fr", alignItems: "center", gap: 8 }}
          >
            {DAYS[d]}
            <input
              name={`d${d}`}
              defaultValue={text(d)}
              placeholder="Closed (or e.g. 18:00-22:00)"
              style={{ marginTop: 0 }}
            />
          </label>
        ))}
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
        intro="Patients only ever see free times inside these hours. Several ranges per day are allowed, separated by commas."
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
