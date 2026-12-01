import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listClosures, listDoctorsForAdmin, upcomingClosureClashes } from "@/server/domain/admin-catalogue";
import { fmtWhen } from "@/lib/time";
import { dbDateToStr, fmtDateStr, minutesToHHMM, todayLocal } from "@/lib/time";
import {
  addBankHolidaysAction,
  addClosureAction,
  bulkCancelAction,
  deleteClosureAction,
} from "../hours/actions";

export const metadata = { title: "Closed days" };

export default async function ClosedDays() {
  const { actor, user } = await requireStaff("hours.manage");
  const [closures, doctors, affected] = await Promise.all([
    listClosures(actor),
    listDoctorsForAdmin(actor),
    upcomingClosureClashes(actor),
  ]);
  const thisYear = Number(todayLocal(new Date()).slice(0, 4));
  const mine = doctors.filter((d) => user.role !== "DOCTOR" || d.id === user.doctorId);
  return (
    <>
      <AdminHead
        title="Closed days and time off"
        intro="Add bank holidays, training days or doctor leave. Those times disappear from the booking page straight away."
      />
      {affected.map((g) => (
        <div className="alert" key={g.closureId} role="status">
          <b>
            {g.appointments.length} booking(s) fall inside a closure ({g.label}):
          </b>{" "}
          {g.appointments.map((a) => `${a.reference} ${fmtWhen(a.startsAt)}`).join("; ")}
          {g.canCancel ? (
            <ActionForm
              action={bulkCancelAction}
              confirm={`Cancel all ${g.appointments.length} booking(s), email the patients and refund online payments?`}
              style={{ marginTop: 8 }}
            >
              <input type="hidden" name="closureId" value={g.closureId} />
              <div className="row2">
                <label className="field">
                  Message reason (no health details)
                  <input name="reason" defaultValue="The doctor is unavailable" />
                </label>
                <Submit className="btn sm">Cancel all and notify</Submit>
              </div>
            </ActionForm>
          ) : (
            <p className="small" style={{ marginTop: 8 }}>
              Ask reception or the practice manager to cancel these.
            </p>
          )}
        </div>
      ))}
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
          {user.role !== "DOCTOR" ? (
            <div className="card">
              <h2 style={{ fontSize: "1.05rem" }}>Irish bank holidays</h2>
              <p className="small mut">
                Closes the clinic on every public holiday (Christmas, St Stephen&rsquo;s Day, Easter Monday
                and the others). Days already closed are skipped.
              </p>
              <div className="row">
                {[thisYear, thisYear + 1].map((y) => (
                  <ActionForm action={addBankHolidaysAction} key={y}>
                    <input type="hidden" name="year" value={y} />
                    <Submit className="btn ghost sm">Add {y} bank holidays</Submit>
                  </ActionForm>
                ))}
              </div>
            </div>
          ) : null}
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
                      {dbDateToStr(c.endDate) !== dbDateToStr(c.startDate)
                        ? ` – ${fmtDateStr(dbDateToStr(c.endDate))}`
                        : ""}
                      {c.startMin !== null && c.endMin !== null
                        ? ` ${minutesToHHMM(c.startMin)}–${minutesToHHMM(c.endMin)}`
                        : ""}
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
