"use client";
import { useState, useTransition } from "react";
import { QuestionnaireForm } from "@/components/booking/QuestionnaireForm";
import {
  QUESTION_TYPES,
  type Answers,
  type QuestionDef,
  type QuestionTypeT,
  type ShowIf,
  type VersionContent,
} from "@/lib/schemas/questionnaire";
import { saveDraftAction } from "../actions";

const TYPE_LABEL: Record<QuestionTypeT, string> = {
  TEXT: "Short text",
  TEXTAREA: "Long text",
  YESNO: "Yes / no",
  SINGLE: "Choose one",
  MULTI: "Choose several",
  SCALE: "Scale 0–10",
  DATE: "Date",
  FILE: "File upload",
};

function blankQuestion(n: number): QuestionDef {
  return {
    key: `q_${Date.now().toString(36)}_${n}`,
    type: "TEXT",
    label: "New question",
    helpText: null,
    required: false,
    options: null,
    showIf: null,
    redFlag: null,
    minValue: null,
    maxValue: null,
    accept: [],
    multiple: false,
    maxSizeMb: null,
  };
}
const optsToText = (q: QuestionDef) =>
  (q.options ?? []).map((o) => `${o.value} | ${o.label}${o.exclusive ? " | exclusive" : ""}`).join("\n");
function textToOpts(t: string) {
  return t
    .split("\n")
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter((p) => p[0])
    .map(([value = "", label, ex]) => ({
      value: value.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
      label: label || value,
      ...(ex === "exclusive" ? { exclusive: true } : {}),
    }));
}
function showIfParts(s: ShowIf | null | undefined): { qid: string; values: string } {
  if (!s || "all" in s) return { qid: "", values: "" };
  return { qid: s.questionId, values: "equals" in s ? s.equals : s.in.join(", ") };
}

/** Visual questionnaire editor: sections, questions, options, show-if, safety messages, preview. */
export function Builder({
  questionnaireId,
  versionId,
  initial,
  canEdit,
  clinicPhone,
}: {
  questionnaireId: string;
  versionId: string | null;
  initial: VersionContent;
  canEdit: boolean;
  clinicPhone: string;
}) {
  const [content, setContent] = useState<VersionContent>(initial);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<Answers>({});
  const [tab, setTab] = useState<"edit" | "preview">(canEdit ? "edit" : "preview");

  const update = (fn: (c: VersionContent) => void) =>
    setContent((c) => {
      const next = structuredClone(c);
      fn(next);
      return next;
    });
  const allKeysBefore = (si: number, qi: number) =>
    content.sections
      .flatMap((s, i) => (i < si ? s.questions : i === si ? s.questions.slice(0, qi) : []))
      .map((q) => ({ key: q.key, label: q.label }));
  const move = <T,>(arr: T[], i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  };

  return (
    <div>
      <div className="chipbar" role="tablist" aria-label="Mode" style={{ marginBottom: 12 }}>
        {canEdit ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "edit"}
            className={`fchip${tab === "edit" ? " on" : ""}`}
            onClick={() => setTab("edit")}
          >
            Edit
          </button>
        ) : null}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "preview"}
          className={`fchip${tab === "preview" ? " on" : ""}`}
          onClick={() => setTab("preview")}
        >
          Preview as a patient
        </button>
      </div>
      {tab === "preview" ? (
        <QuestionnaireForm
          idPrefix="pv"
          sections={content.sections}
          answers={preview}
          ctx={{ sexAtBirth: "FEMALE", ageYears: 35 }}
          clinicPhone={clinicPhone}
          onChange={(k, v) =>
            setPreview((a) => {
              const n = { ...a };
              if (v === undefined) delete n[k];
              else n[k] = v;
              return n;
            })
          }
        />
      ) : (
        <>
          {content.sections.map((s, si) => (
            <section className="card" key={si} style={{ marginBottom: 14 }}>
              <div className="row2">
                <label className="field">
                  Section title
                  <input
                    value={s.title}
                    onChange={(e) => update((c) => void (c.sections[si]!.title = e.target.value))}
                  />
                </label>
                <span className="actions">
                  <button
                    type="button"
                    className="btn ghost sm"
                    aria-label="Move section up"
                    onClick={() => update((c) => move(c.sections, si, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn ghost sm"
                    aria-label="Move section down"
                    onClick={() => update((c) => move(c.sections, si, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn ghost sm danger"
                    onClick={() => update((c) => void c.sections.splice(si, 1))}
                  >
                    Remove section
                  </button>
                </span>
              </div>
              {s.questions.map((q, qi) => {
                const si_ = showIfParts(q.showIf);
                const earlier = allKeysBefore(si, qi);
                return (
                  // BUG-4.5: positional key, so editing the Id does not remount (and collapse) the panel.
                  <details key={`q-${si}-${qi}`} style={{ background: "#f7f8fb", boxShadow: "none" }}>
                    <summary>
                      {qi + 1}. {q.label}{" "}
                      <span className="small mut" style={{ marginLeft: 6 }}>
                        ({TYPE_LABEL[q.type]}
                        {q.required ? ", required" : ""}
                        {q.showIf ? ", conditional" : ""}
                        {q.redFlag ? ", safety message" : ""})
                      </span>
                    </summary>
                    <div className="formgrid">
                      <label className="field">
                        Question
                        <input
                          value={q.label}
                          onChange={(e) =>
                            update((c) => void (c.sections[si]!.questions[qi]!.label = e.target.value))
                          }
                        />
                      </label>
                      <label className="field">
                        Type
                        <select
                          value={q.type}
                          onChange={(e) =>
                            update((c) => {
                              const t = e.target.value as QuestionTypeT;
                              const qq = c.sections[si]!.questions[qi]!;
                              qq.type = t;
                              if ((t === "SINGLE" || t === "MULTI") && !qq.options?.length)
                                qq.options = [
                                  { value: "a", label: "Option A" },
                                  { value: "b", label: "Option B" },
                                ];
                            })
                          }
                        >
                          {QUESTION_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {TYPE_LABEL[t]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        Id (stable, letters/digits/_)
                        <input
                          value={q.key}
                          onChange={(e) =>
                            update(
                              (c) =>
                                void (c.sections[si]!.questions[qi]!.key = e.target.value
                                  .toLowerCase()
                                  .replace(/[^a-z0-9_]/g, "_")),
                            )
                          }
                        />
                      </label>
                    </div>
                    <label className="field">
                      Help text (optional)
                      <input
                        value={q.helpText ?? ""}
                        onChange={(e) =>
                          update(
                            (c) => void (c.sections[si]!.questions[qi]!.helpText = e.target.value || null),
                          )
                        }
                      />
                    </label>
                    {q.type === "SINGLE" || q.type === "MULTI" ? (
                      <label className="field">
                        Options, one per line: value | label (add “| exclusive” for “None of the above”)
                        <textarea
                          rows={4}
                          defaultValue={optsToText(q)}
                          onBlur={(e) =>
                            update(
                              (c) =>
                                void (c.sections[si]!.questions[qi]!.options = textToOpts(e.target.value)),
                            )
                          }
                        />
                      </label>
                    ) : null}
                    <label className="chk">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) =>
                          update((c) => void (c.sections[si]!.questions[qi]!.required = e.target.checked))
                        }
                      />{" "}
                      Required
                    </label>
                    <div className="row2">
                      <label className="field">
                        Only show if question…
                        <select
                          value={si_.qid}
                          onChange={(e) =>
                            update((c) => {
                              const qq = c.sections[si]!.questions[qi]!;
                              qq.showIf = e.target.value
                                ? {
                                    questionId: e.target.value,
                                    in: si_.values ? si_.values.split(",").map((x) => x.trim()) : ["yes"],
                                  }
                                : null;
                            })
                          }
                        >
                          <option value="">Always show</option>
                          <option value="patient.sexAtBirth">Patient: sex at birth</option>
                          {earlier.map((k) => (
                            <option key={k.key} value={k.key}>
                              {k.label.slice(0, 60)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {si_.qid ? (
                        <label className="field">
                          …has any of these values (comma separated)
                          <input
                            defaultValue={si_.values}
                            onBlur={(e) =>
                              update(
                                (c) =>
                                  void (c.sections[si]!.questions[qi]!.showIf = {
                                    questionId: si_.qid,
                                    in: e.target.value
                                      .split(",")
                                      .map((x) => x.trim())
                                      .filter(Boolean),
                                  }),
                              )
                            }
                          />
                        </label>
                      ) : null}
                    </div>
                    <div className="row2">
                      <label className="field">
                        Safety message (red flag)
                        <select
                          value={q.redFlag?.severity ?? ""}
                          onChange={(e) =>
                            update((c) => {
                              const qq = c.sections[si]!.questions[qi]!;
                              qq.redFlag = e.target.value
                                ? {
                                    severity: e.target.value as "emergency" | "urgent",
                                    when: qq.redFlag?.when ?? { in: ["yes"] },
                                    message:
                                      qq.redFlag?.message ?? "If this is happening now, call 112 or 999.",
                                  }
                                : null;
                            })
                          }
                        >
                          <option value="">None</option>
                          <option value="emergency">Emergency (red)</option>
                          <option value="urgent">Urgent (amber)</option>
                        </select>
                      </label>
                      {q.redFlag ? (
                        <label className="field">
                          Show when the answer is (comma separated values)
                          <input
                            defaultValue={q.redFlag.when.in?.join(", ") ?? q.redFlag.when.equals ?? ""}
                            onBlur={(e) =>
                              update(
                                (c) =>
                                  void (c.sections[si]!.questions[qi]!.redFlag!.when = {
                                    in: e.target.value
                                      .split(",")
                                      .map((x) => x.trim())
                                      .filter(Boolean),
                                  }),
                              )
                            }
                          />
                        </label>
                      ) : null}
                    </div>
                    {q.redFlag ? (
                      <label className="field">
                        Message shown to the patient (never blocks booking)
                        <textarea
                          rows={2}
                          value={q.redFlag.message}
                          onChange={(e) =>
                            update(
                              (c) => void (c.sections[si]!.questions[qi]!.redFlag!.message = e.target.value),
                            )
                          }
                        />
                      </label>
                    ) : null}
                    <div className="actions" style={{ marginBottom: 12 }}>
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => update((c) => move(c.sections[si]!.questions, qi, -1))}
                      >
                        Move up
                      </button>
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => update((c) => move(c.sections[si]!.questions, qi, 1))}
                      >
                        Move down
                      </button>
                      <button
                        type="button"
                        className="btn ghost sm danger"
                        onClick={() => update((c) => void c.sections[si]!.questions.splice(qi, 1))}
                      >
                        Delete question
                      </button>
                    </div>
                  </details>
                );
              })}
              <button
                type="button"
                className="btn ghost sm"
                onClick={() =>
                  update(
                    (c) =>
                      void c.sections[si]!.questions.push(blankQuestion(c.sections[si]!.questions.length)),
                  )
                }
              >
                + Add question
              </button>
            </section>
          ))}
          <div className="row">
            <button
              type="button"
              className="btn ghost"
              onClick={() =>
                update((c) => void c.sections.push({ title: "New section", description: "", questions: [] }))
              }
            >
              + Add section
            </button>
            <button
              type="button"
              className="btn"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await saveDraftAction(questionnaireId, versionId, content);
                  setMsg(r.ok ? (r.data ?? "Saved.") : r.message);
                })
              }
            >
              {pending ? "Saving…" : "Save draft"}
            </button>
          </div>
        </>
      )}
      {msg ? (
        <p className="note" role="status" style={{ marginTop: 10 }}>
          {msg}
        </p>
      ) : null}
    </div>
  );
}
