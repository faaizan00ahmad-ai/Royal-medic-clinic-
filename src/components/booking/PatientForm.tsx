"use client";
import { ageOn } from "@/lib/time";
import { DobField } from "./DobField";
import { COVER_TYPES, GUARDIAN_AGE, SEX_AT_BIRTH } from "@/lib/schemas/patient";
import { suggestEmail } from "@/lib/email-typo";

export type PatientValues = Record<string, string | boolean>;

const SEX_LABEL: Record<(typeof SEX_AT_BIRTH)[number], string> = {
  FEMALE: "Female",
  MALE: "Male",
  INTERSEX: "Intersex",
};
const COVER_LABEL: Record<(typeof COVER_TYPES)[number], string> = {
  NONE: "None / paying privately",
  MEDICAL_CARD: "Medical card",
  GP_VISIT_CARD: "GP visit card",
  PRIVATE_INSURANCE: "Private health insurance",
};

/** Registration fields (patient-requirements.md §1). Guardian block appears for under-18s. */
export function PatientForm({
  values,
  set,
  errors,
  medicalCardNote,
  lockEmail,
}: {
  values: PatientValues;
  set: (k: string, v: string | boolean) => void;
  errors: Record<string, string>;
  medicalCardNote: string;
  lockEmail?: boolean;
}) {
  const s = (k: string) => (typeof values[k] === "string" ? values[k] : "");
  const dob = s("dateOfBirth");
  const minor =
    /^\d{4}-\d{2}-\d{2}$/.test(dob) && ageOn(dob, new Date().toISOString().slice(0, 10)) < GUARDIAN_AGE;
  const under16 = minor && ageOn(dob, new Date().toISOString().slice(0, 10)) < 16;
  const cover = s("coverType") || "NONE";
  const emailFix = lockEmail ? null : suggestEmail(s("email"));

  const field = (
    k: string,
    label: string,
    opts: {
      type?: string;
      auto?: string;
      required?: boolean;
      hint?: string;
      disabled?: boolean;
      caps?: boolean;
      after?: React.ReactNode;
    } = {},
  ) => (
    <label className="field" htmlFor={`p-${k}`}>
      {label}
      {opts.required === false ? (
        <span className="hint" style={{ display: "inline", marginLeft: 6 }}>
          (optional)
        </span>
      ) : null}
      {opts.hint ? <span className="hint">{opts.hint}</span> : null}
      <input
        id={`p-${k}`}
        type={opts.type ?? "text"}
        autoComplete={opts.auto}
        autoCapitalize={opts.caps ? "characters" : undefined}
        spellCheck={opts.type === "email" || opts.type === "tel" ? false : undefined}
        value={s(k)}
        disabled={opts.disabled}
        required={opts.required !== false}
        aria-invalid={!!errors[k]}
        aria-describedby={errors[k] ? `p-${k}-e` : undefined}
        onChange={(e) => set(k, e.target.value)}
      />
      {errors[k] ? (
        <span className="ferr" id={`p-${k}-e`}>
          {errors[k]}
        </span>
      ) : null}
      {opts.after}
    </label>
  );

  return (
    <div>
      <div className="edgrid">
        {field("firstName", "First name", { auto: "given-name" })}
        {field("lastName", "Surname", { auto: "family-name" })}
      </div>
      <DobField value={s("dateOfBirth")} onChange={(v) => set("dateOfBirth", v)} error={errors.dateOfBirth} />
      <fieldset
        id="p-sexAtBirth"
        aria-invalid={!!errors.sexAtBirth}
        aria-describedby={errors.sexAtBirth ? "p-sex-e" : undefined}
      >
        <legend>Sex at birth</legend>
        <div className="radios">
          {SEX_AT_BIRTH.map((x) => (
            <label key={x}>
              <input
                type="radio"
                name="sexAtBirth"
                checked={values.sexAtBirth === x}
                onChange={() => set("sexAtBirth", x)}
              />
              {SEX_LABEL[x]}
            </label>
          ))}
        </div>
        {errors.sexAtBirth ? (
          <span className="ferr" id="p-sex-e">
            {errors.sexAtBirth}
          </span>
        ) : null}
      </fieldset>
      <div className="edgrid">
        {field("mobile", "Mobile number", {
          type: "tel",
          auto: "tel",
          hint: "For appointment questions only",
        })}
        {field("email", "Email address", {
          type: "email",
          auto: "email",
          disabled: lockEmail,
          hint: lockEmail ? "Confirmed with your code" : undefined,
          after: emailFix ? (
            <span className="hint email-fix" role="status">
              Did you mean{" "}
              <button type="button" className="linkbtn" onClick={() => set("email", emailFix)}>
                {emailFix}
              </button>
              ?
            </span>
          ) : null,
        })}
      </div>
      <div className="edgrid">
        {field("addressLine1", "Address line 1", { auto: "address-line1" })}
        {field("addressLine2", "Address line 2", { auto: "address-line2", required: false })}
        {field("town", "Town or city", { auto: "address-level2" })}
        {field("eircode", "Eircode", {
          auto: "postal-code",
          caps: true,
          hint: "e.g. D02 AB12. Don't know it? Look it up free at finder.eircode.ie",
        })}
      </div>

      {minor ? (
        <div className="card" style={{ background: "#f7f8fb", boxShadow: "none", margin: "8px 0 14px" }}>
          <h3 style={{ marginBottom: 6 }}>Parent or legal guardian</h3>
          <p className="small mut" style={{ marginTop: 0 }}>
            Required because the patient is under 18.
            {under16 ? " A parent or guardian must attend with patients under 16." : ""}
          </p>
          <div className="edgrid">
            {field("guardianName", "Guardian name")}
            {field("guardianRelationship", "Relationship to patient", {
              hint: "e.g. mother, father, legal guardian",
            })}
            {field("guardianPhone", "Guardian phone", { type: "tel" })}
            {field("guardianEmail", "Guardian email", { type: "email", required: false })}
          </div>
        </div>
      ) : null}

      <fieldset>
        <legend>Medical card or health insurance</legend>
        <div className="radios">
          {COVER_TYPES.map((c) => (
            <label key={c}>
              <input
                type="radio"
                name="coverType"
                checked={cover === c}
                onChange={() => set("coverType", c)}
              />
              {COVER_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>
      {cover === "MEDICAL_CARD" || cover === "GP_VISIT_CARD" ? (
        <p className="alert">{medicalCardNote}</p>
      ) : null}
      {cover !== "NONE"
        ? field("coverDetails", cover === "PRIVATE_INSURANCE" ? "Insurer and policy number" : "Card number", {
            required: false,
            hint: "Stored encrypted",
          })
        : null}

      <details style={{ background: "#f7f8fb", boxShadow: "none" }}>
        <summary>More details (optional)</summary>
        <div className="edgrid">
          {field("preferredName", "Preferred name", { required: false })}
          {field("emergencyContactName", "Emergency contact name", { required: false })}
          {field("emergencyContactPhone", "Emergency contact number", { type: "tel", required: false })}
          {field("gpName", "Registered GP name", { required: false })}
          {field("gpPractice", "GP practice", { required: false })}
          {field("preferredLanguage", "Preferred language", { required: false })}
        </div>
        <label className="chk">
          <input
            type="checkbox"
            checked={values.interpreterRequired === true}
            onChange={(e) => set("interpreterRequired", e.target.checked)}
          />
          <span>I would like an interpreter</span>
        </label>
      </details>
    </div>
  );
}
