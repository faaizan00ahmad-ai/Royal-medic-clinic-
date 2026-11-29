import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listClosures, listDoctorsForAdmin } from "@/server/domain/admin-catalogue";
import { dbDateToStr, fmtDateStr, minutesToHHMM, todayLocal } from "@/lib/time";
import { addClosureAction, deleteClosureAction } from "../hours/actions";

export const metadata = { title: "Closed days" };

export default async function ClosedDays() {
  const { actor, user } = await requireStaff("hours.manage");
  const [closures, doctors] = await Promise.all([listClosures(actor), listDoctorsForAdmin(actor)]);
  const mine = doctors.filter((d) => user.role !== "DOCTOR" || d.id === user.doctorId);
  return (
    <>
      <AdminHead title="Closed days and time off" intro="Add bank holidays, training days or doctor leave. Those times disappear from the booking page straight away." />
      <div className="dash2">
        <div className="col">
          <div className="card">
            <ActionForm action={addClosureAction} resetOnSuccess>
              <label className="field">
                Who
                <select name="doctorId">
                  {user.role !== "DOCTOR" ? <option value="">Whole clinic</option> : null}
                  {mine.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="formgrid">
                <label className="field">
                  From date
                  <input type="date" name="startDate" min={todayLocal(new Date())} required />
                </label>
                <label className="field">
                  To date (optional)
                  <input type="date" name="endDate" min={todayLocal(new Date())} />
                </label>
                <label className="field">
                  From time (optional)
                  <input type="time" name="start" step={900} />
                </label>
                <label className="field">
                  To time (optional)
                  <input type="time" name="end" step={900} />
                </label>
              </div>
              <label className="field">
                Reason
                <input name="reason" placeholder="e.g. Bank holiday, Staff training day" />
              </label>
              <label className="chk">
                <input type="checkbox" name="showOnSite" defaultChecked /> Show on the Contact page
              </label>
              <Submit>Add closure</Submit>
            </ActionForm>
          </div>
        </div>
        <div className="col">
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Dates</th>
                  <th>Who</th>
                  <th>Reason</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {closures.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {fmtDateStr(dbDateToStr(c.startDate))}
                      {dbDateToStr(c.endDate) !== dbDateToStr(c.startDate) ? ` – ${fmtDateStr(dbDateToStr(c.endDate))}` : ""}
                      {c.startMin !== null && c.endMin !== null ? ` ${minutesToHHMM(c.startMin)}–${minutesToHHMM(c.endMin)}` : ""}
                    </td>
                    <td>{c.doctor?.name ?? "Whole clinic"}</td>
                    <td>{c.reason}</td>
                    <td>
                      <ActionForm action={deleteClosureAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <Submit className="btn ghost sm">Remove</Submit>
                      </ActionForm>
                    </td>
                  </tr>
                ))}
                {!closures.length ? (
                  <tr>
                    <td colSpan={4} className="mut">
                      No closures added.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
