"use client";
import { useState } from "react";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { walkInAction } from "../appointments/actions";
import { searchPatientsAction } from "./actions";

interface Props {
  services: { id: string; name: string; durationMin: number; doctorIds: string[] }[];
  doctors: { id: string; name: string }[];
  today: string;
  nowTime: string;
}

export function WalkInForm({ services, doctors, today, nowTime }: Props) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const svcDoctors = doctors.filter((d) =>
    services.find((s) => s.id === serviceId)?.doctorIds.includes(d.id),
  );
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: string; label: string }[]>([]);
  const [chosen, setChosen] = useState<{ id: string; label: string } | null>(null);

  return (
    <ActionForm action={walkInAction} className="dash2" resetOnSuccess>
      <div className="col">
        <div className="card">
          <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Appointment</h2>
          <fieldset>
            <legend>Type</legend>
            <div className="radios">
              <label>
                <input type="radio" name="source" value="WALKIN" defaultChecked /> Walk-in
              </label>
              <label>
                <input type="radio" name="source" value="PHONE" /> Phone booking
              </label>
            </div>
          </fieldset>
          <label className="field">
            Service
            <select name="serviceId" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.durationMin} min)
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Doctor
            <select name="doctorId">
              {(svcDoctors.length ? svcDoctors : doctors).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <div className="row2">
            <label className="field">
              Date
              <input type="date" name="date" defaultValue={today} required />
            </label>
            <label className="field">
              Time
              <input type="time" name="time" step={900} defaultValue={nowTime} required />
            </label>
          </div>
          <label className="field">
            Admin note (optional, no clinical details)
            <input name="note" maxLength={500} />
          </label>
          <label className="chk">
            <input type="checkbox" name="sendConfirmation" /> Email a confirmation (if the patient has an
            email)
          </label>
          <Submit>Book</Submit>
        </div>
      </div>
      <div className="col">
        <div className="card">
          <h2 style={{ fontSize: "1.05rem", marginBottom: 10 }}>Patient</h2>
          <label className="field">
            Find an existing patient (name, email, mobile or date of birth YYYY-MM-DD)
            <input
              value={q}
              onChange={async (e) => {
                setQ(e.target.value);
                if (e.target.value.trim().length >= 2) setResults(await searchPatientsAction(e.target.value));
                else setResults([]);
              }}
            />
          </label>
          {results.map((r) => (
            <button
              type="button"
              key={r.id}
              className={`li${chosen?.id === r.id ? " sel" : ""}`}
              onClick={() => setChosen(r)}
            >
              <span>
                <b>{r.label}</b>
              </span>
            </button>
          ))}
          {chosen ? (
            <p className="note">
              Booking for <b>{chosen.label}</b>.{" "}
              <button type="button" className="btn ghost sm" onClick={() => setChosen(null)}>
                Clear
              </button>
            </p>
          ) : null}
          <input type="hidden" name="existingPatientId" value={chosen?.id ?? ""} />
          {!chosen ? (
            <>
              <p className="small mut">
                Or quick-register a new patient (the rest is completed at reception):
              </p>
              <div className="formgrid">
                <label className="field">
                  First name
                  <input name="firstName" />
                </label>
                <label className="field">
                  Surname
                  <input name="lastName" />
                </label>
                <label className="field">
                  Date of birth
                  <input type="date" name="dateOfBirth" />
                </label>
                <label className="field">
                  Sex at birth
                  <select name="sexAtBirth" defaultValue="">
                    <option value="" disabled>
                      Choose
                    </option>
                    <option value="FEMALE">Female</option>
                    <option value="MALE">Male</option>
                    <option value="INTERSEX">Intersex</option>
                  </select>
                </label>
                <label className="field">
                  Mobile
                  <input name="mobile" type="tel" />
                </label>
                <label className="field">
                  Email (optional)
                  <input name="email" type="email" />
                </label>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </ActionForm>
  );
}
