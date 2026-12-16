"use client";
import { useState } from "react";
import type { AnswerValue, Answers, QuestionDef, SectionDef } from "@/lib/schemas/questionnaire";
import { redFlagMatches, visibleKeys, type PatientContext } from "@/lib/questionnaire/evaluate";
import { telHref } from "@/lib/format";

export interface UploadedFile {
  id: string;
  name: string;
  size: number;
}

interface Props {
  idPrefix: string;
  sections: SectionDef[];
  answers: Answers;
  onChange: (key: string, value: AnswerValue | undefined) => void;
  ctx: PatientContext;
  errors?: Record<string, string>;
  clinicPhone: string;
  /** Upload handler for FILE questions; omitted in admin preview. */
  onUpload?: (questionKey: string, file: File) => Promise<UploadedFile | string>;
  onRemoveUpload?: (questionKey: string, id: string) => void;
  uploadedNames?: Record<string, UploadedFile>;
}

/** Renders a questionnaire version with conditional questions and red-flag safety messages. */
export function QuestionnaireForm(p: Props) {
  const visible = visibleKeys(p.sections, p.answers, p.ctx);
  return (
    <div>
      {p.sections.map((s, si) => {
        const qs = s.questions.filter((q) => visible.has(q.key));
        if (!qs.length) return null;
        return (
          <section
            className="card qsec"
            key={`${p.idPrefix}-s${si}`}
            aria-labelledby={`${p.idPrefix}-s${si}`}
          >
            <h3 id={`${p.idPrefix}-s${si}`}>{s.title}</h3>
            {s.description ? <p className="small mut">{s.description}</p> : null}
            {qs.map((q) => (
              <Question key={q.key} q={q} {...p} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Question({
  q,
  idPrefix,
  answers,
  onChange,
  errors,
  clinicPhone,
  onUpload,
  onRemoveUpload,
  uploadedNames,
}: Props & { q: QuestionDef }) {
  const id = `${idPrefix}-${q.key}`;
  const v = answers[q.key];
  const err = errors?.[q.key];
  const describedBy =
    [q.helpText ? `${id}-h` : "", err ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined;
  const flag = q.redFlag && redFlagMatches(q.redFlag, v) ? q.redFlag : null;
  const label = (
    <>
      {q.label}
      {q.required ? (
        <span aria-hidden="true"> *</span>
      ) : (
        <span className="hint" style={{ display: "inline", marginLeft: 6 }}>
          (optional)
        </span>
      )}
    </>
  );
  const help = q.helpText ? (
    <span className="hint" id={`${id}-h`}>
      {q.helpText}
    </span>
  ) : null;
  const errEl = err ? (
    <span className="ferr" id={`${id}-e`} role="alert">
      {err}
    </span>
  ) : null;

  let control: React.ReactNode;
  switch (q.type) {
    case "TEXT":
    case "DATE":
    case "TEXTAREA": {
      const common = {
        id,
        value: typeof v === "string" ? v : "",
        required: q.required,
        "aria-required": q.required,
        "aria-invalid": !!err,
        "aria-describedby": describedBy,
        onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
          onChange(q.key, e.target.value || undefined),
      };
      control =
        q.type === "TEXTAREA" ? (
          <>
            <textarea {...common} rows={3} maxLength={2000} />
            <span className="hint" aria-live="polite">
              {(typeof v === "string" ? v.length : 0).toLocaleString("en-IE")} / 2,000 characters
            </span>
          </>
        ) : (
          <input
            {...common}
            type={q.type === "DATE" ? "date" : "text"}
            maxLength={500}
            max={q.type === "DATE" ? new Date().toISOString().slice(0, 10) : undefined}
          />
        );
      return (
        <div className="q">
          <label className="field" htmlFor={id}>
            {label}
            {help}
            {control}
            {errEl}
          </label>
          {flag ? <FlagMessage flag={flag} phone={clinicPhone} /> : null}
        </div>
      );
    }
    case "YESNO":
    case "SINGLE": {
      const opts =
        q.type === "YESNO"
          ? [
              { value: "yes", label: "Yes" },
              { value: "no", label: "No" },
            ]
          : (q.options ?? []);
      control = (
        <div className="radios">
          {opts.map((o) => (
            <label key={o.value}>
              <input
                type="radio"
                name={id}
                value={o.value}
                checked={v === o.value}
                onChange={() => onChange(q.key, o.value)}
              />
              {o.label}
            </label>
          ))}
        </div>
      );
      break;
    }
    case "MULTI": {
      const arr = Array.isArray(v) ? v : [];
      const exclusive = new Set((q.options ?? []).filter((o) => o.exclusive).map((o) => o.value));
      control = (
        <div>
          {(q.options ?? []).map((o) => {
            const flagged = !!q.redFlag && arr.includes(o.value) && redFlagMatches(q.redFlag, [o.value]);
            return (
              <div key={o.value}>
                <label className="chk">
                  <input
                    type="checkbox"
                    checked={arr.includes(o.value)}
                    onChange={(e) => {
                      let next = e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value);
                      if (e.target.checked)
                        next = exclusive.has(o.value) ? [o.value] : next.filter((x) => !exclusive.has(x));
                      onChange(q.key, next.length ? next : undefined);
                    }}
                  />
                  <span>{o.label}</span>
                </label>
                {/* Persona 3: the safety line appears next to the answer that triggered it (visible at 200% zoom). */}
                <span aria-live="polite">
                  {flagged ? (
                    <span
                      className="small"
                      style={{ display: "block", margin: "0 0 8px 32px", color: "#6c1620", fontWeight: 700 }}
                    >
                      {q.redFlag?.severity === "emergency"
                        ? "If this is happening now, call 112 or 999."
                        : "Please read the safety message below."}{" "}
                      Your answers are not reviewed in real time.
                    </span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      );
      break;
    }
    case "SCALE": {
      const min = q.minValue ?? 0;
      const max = q.maxValue ?? 10;
      const nums = Array.from({ length: max - min + 1 }, (_, i) => min + i);
      control = (
        <>
          <div className="scale" style={{ gridTemplateColumns: `repeat(${nums.length}, minmax(0,1fr))` }}>
            {nums.map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  name={id}
                  value={n}
                  checked={v === n}
                  onChange={() => onChange(q.key, n)}
                />
                {n}
              </label>
            ))}
          </div>
          <div className="scalehint" aria-hidden="true">
            <span>{min} = none</span>
            <span>{max} = worst</span>
          </div>
        </>
      );
      break;
    }
    case "FILE":
      control = onUpload ? (
        <FileControl
          q={q}
          id={id}
          value={Array.isArray(v) ? v : []}
          onChange={(ids) => onChange(q.key, ids.length ? ids : undefined)}
          onUpload={onUpload}
          onRemove={onRemoveUpload}
          names={uploadedNames ?? {}}
        />
      ) : (
        <p className="small mut">File upload (shown to patients)</p>
      );
      break;
  }
  return (
    <fieldset className="q" id={id} aria-describedby={describedBy} aria-invalid={!!err}>
      <legend>{label}</legend>
      {help}
      {control}
      {errEl}
      {flag ? <FlagMessage flag={flag} phone={clinicPhone} /> : null}
    </fieldset>
  );
}

function FlagMessage({ flag, phone }: { flag: NonNullable<QuestionDef["redFlag"]>; phone: string }) {
  return (
    <div
      className={`alert ${flag.severity === "emergency" ? "red" : "amber"}`}
      role="alert"
      style={{ marginTop: 8 }}
    >
      <p>{flag.message}</p>
      <p>
        {flag.severity === "emergency" ? (
          <>
            <a href="tel:112">Call 112</a> or <a href="tel:999">999</a>.{" "}
          </>
        ) : null}
        Clinic: <a href={telHref(phone)}>{phone}</a>. You can still continue with your booking.
      </p>
      <p className="small">This message is for your safety. Your answers are not reviewed in real time.</p>
    </div>
  );
}

function FileControl({
  q,
  id,
  value,
  onChange,
  onUpload,
  onRemove,
  names,
}: {
  q: QuestionDef;
  id: string;
  value: string[];
  onChange: (ids: string[]) => void;
  onUpload: NonNullable<Props["onUpload"]>;
  onRemove?: Props["onRemoveUpload"];
  names: Record<string, UploadedFile>;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <p className="small mut" style={{ margin: "0 0 8px" }}>
        JPEG, PNG or PDF, up to {q.maxSizeMb ?? 4} MB each. Files are encrypted and seen only by the clinical
        team.
      </p>
      {value.map((uid) => (
        <div className="row small" key={uid} style={{ marginBottom: 6 }}>
          <span>📎 {names[uid]?.name ?? "Uploaded file"}</span>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              onRemove?.(q.key, uid);
              onChange(value.filter((x) => x !== uid));
            }}
          >
            Remove
          </button>
        </div>
      ))}
      {(q.multiple || value.length === 0) && value.length < 5 ? (
        <label className="btn ghost sm" htmlFor={`${id}-file`} style={{ cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Uploading…" : "Choose a file"}
          <input
            id={`${id}-file`}
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,application/pdf"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setBusy(true);
              setMsg("");
              const r = await onUpload(q.key, f);
              setBusy(false);
              if (typeof r === "string") setMsg(r);
              else onChange([...value, r.id]);
            }}
          />
        </label>
      ) : null}
      {msg ? (
        <span className="ferr" role="alert">
          {msg}
        </span>
      ) : null}
    </div>
  );
}
