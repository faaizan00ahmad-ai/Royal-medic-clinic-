"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { checkCode, extendMyHold, holdSlot, loadQuestionnaires, releaseHold, sendCode, submit, type HoldView } from "./actions";
import { QuestionnaireForm, type UploadedFile } from "@/components/booking/QuestionnaireForm";
import { PatientForm, type PatientValues } from "@/components/booking/PatientForm";
import { PatientInputSchema, fieldErrors } from "@/lib/schemas/patient";
import { validateAnswers } from "@/lib/questionnaire/evaluate";
import type { AnswerValue, Answers } from "@/lib/schemas/questionnaire";
import type { KnownPatient } from "@/server/domain/patients";
import type { ResolvedQuestionnaire } from "@/server/domain/questionnaires/resolve";
import { ageOn } from "@/lib/time";

export interface WizardService {
  slug: string;
  name: string;
  durationMin: number;
  priceCents: number;
  priceLabel: string;
  paymentMode: "ONLINE_ONLY" | "CLINIC_ONLY" | "BOTH";
  eligibilityNote: string | null;
  doctors: { id: string; name: string }[];
  phoneOnly: boolean;
}

interface Props {
  services: WizardService[];
  initial: { service?: string; date?: string; time?: string };
  restored: (HoldView & { reference?: string }) | null;
  emergencyHtml: string;
  introHtml: string;
  medicalCardNote: string;
  cancellationText: string;
  clinicPhone: string;
  mocked: boolean;
  notice?: string;
}

interface Avail {
  days: { date: string; count: number }[];
  slots: Record<string, { t: string; start: string; doctors: string[] }[]>;
}

const STEPS = ["Service", "Time", "You", "Health questions", "Confirm & pay"];
const todayDublin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());
const fmtDay = (d: string) => new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Dublin" }).format(new Date(iso));
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function blankPatient(email = ""): PatientValues {
  return { email, coverType: "NONE", interpreterRequired: false };
}

async function compressImage(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png)$/.test(file.type) || file.size < 1_500_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.85));
  } catch {
    return file;
  }
}

export function Wizard(p: Props) {
  const initialService = p.services.find((s) => s.slug === p.initial.service) ?? (p.restored ? p.services.find((s) => s.slug === p.restored?.serviceSlug) : undefined);
  const [step, setStep] = useState(p.restored ? 3 : initialService ? 2 : 1);
  const [service, setService] = useState<WizardService | undefined>(initialService);
  const [doctor, setDoctor] = useState<string>("any");
  const [from, setFrom] = useState(todayDublin());
  const [avail, setAvail] = useState<Avail | null>(null);
  const [availErr, setAvailErr] = useState("");
  const [reload, setReload] = useState(0);
  const [date, setDate] = useState<string | null>(p.initial.date ?? null);
  const [slot, setSlot] = useState<string | null>(p.initial.time ?? null);
  const [hold, setHold] = useState<HoldView | null>(p.restored);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(p.notice ?? "");
  // identify
  const [email, setEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [codeErr, setCodeErr] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const [verified, setVerified] = useState(false);
  const [known, setKnown] = useState<KnownPatient[]>([]);
  const [who, setWho] = useState<string>("new");
  const [relationship, setRelationship] = useState<"SELF" | "PARENT" | "GUARDIAN" | "CARER" | "SPOUSE_PARTNER" | "OTHER">("SELF");
  const [patient, setPatient] = useState<PatientValues>(blankPatient());
  const [pErrors, setPErrors] = useState<Record<string, string>>({});
  // questionnaires
  const [qs, setQs] = useState<ResolvedQuestionnaire[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answers>>({});
  const [qErrors, setQErrors] = useState<Record<string, Record<string, string>>>({});
  const [uploads, setUploads] = useState<Record<string, UploadedFile>>({});
  // confirm
  const [consents, setConsents] = useState({ privacy: false, terms: false, comms: false, health: false, marketing: false });
  const [cErrors, setCErrors] = useState<Record<string, string>>({});
  const [payChoice, setPayChoice] = useState<"ONLINE" | "CLINIC">("ONLINE");
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const multiDoctor = (service?.doctors.length ?? 0) >= 2;
  const ctx = useMemo(
    () => ({
      sexAtBirth: typeof patient.sexAtBirth === "string" ? patient.sexAtBirth : undefined,
      ageYears: typeof patient.dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patient.dateOfBirth) ? ageOn(patient.dateOfBirth, todayDublin()) : undefined,
    }),
    [patient.sexAtBirth, patient.dateOfBirth],
  );
  const medicalCard = patient.coverType === "MEDICAL_CARD" || patient.coverType === "GP_VISIT_CARD";
  const canOnline = !!service && service.priceCents > 0 && service.paymentMode !== "CLINIC_ONLY" && !medicalCard;
  const canClinic = !!service && (service.paymentMode !== "ONLINE_ONLY" || medicalCard || service.priceCents === 0);

  useEffect(() => {
    if (!canOnline && canClinic) setPayChoice("CLINIC");
    else if (canOnline && !canClinic) setPayChoice("ONLINE");
  }, [canOnline, canClinic]);

  useEffect(() => {
    headRef.current?.focus();
  }, [step]);

  // Availability for the time step (always live).
  useEffect(() => {
    if (step !== 2 || !service) return;
    let alive = true;
    setAvail(null);
    setAvailErr("");
    fetch(`/api/availability?service=${service.slug}&doctor=${doctor}&from=${from}&days=10`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Avail>) : Promise.reject(new Error())))
      .then((d) => {
        if (!alive) return;
        setAvail(d);
        setDate((cur) => (cur && d.slots[cur]?.length ? cur : (d.days.find((x) => x.count > 0)?.date ?? null)));
      })
      .catch(() => alive && setAvailErr("Free times could not be loaded. Please try again or phone the clinic."));
    return () => {
      alive = false;
    };
  }, [step, service, doctor, from, reload]);

  const onHoldExpired = useCallback(() => {
    setHold(null);
    setStep(2);
    setSlot(null);
    setMsg("Your held time has expired. Please choose a time again.");
  }, []);

  async function chooseSlot() {
    if (!service || !slot) return;
    setBusy(true);
    setMsg("");
    const r = await holdSlot({ serviceSlug: service.slug, doctorId: doctor, start: slot });
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      if (r.error === "SLOT_TAKEN" || r.error === "SLOT_INVALID") {
        setSlot(null);
        setReload((n) => n + 1);
      }
      return;
    }
    setHold(r.data);
    setStep(3);
  }

  async function doSendCode() {
    setBusy(true);
    setMsg("");
    const r = await sendCode(email);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      if (r.error === "HOLD_EXPIRED") onHoldExpired();
      return;
    }
    setCodeSent(true);
    setCode("");
    setCodeErr("");
    setDevCode(r.data.devCode ?? null);
    setCooldown(30);
    setTimeout(() => codeRef.current?.focus(), 0);
  }

  async function doVerify() {
    setBusy(true);
    setMsg("");
    const r = await checkCode(email, code.trim());
    setBusy(false);
    if (!r.ok) {
      setCodeErr(r.message);
      codeRef.current?.focus();
      return;
    }
    setVerified(true);
    setKnown(r.data.patients);
    const self = r.data.patients.find((k) => k.relationship === "SELF") ?? r.data.patients[0];
    if (self) {
      setWho(self.id);
      setPatient({ ...self.details });
    } else setPatient(blankPatient(email.trim().toLowerCase()));
  }

  function pickWho(id: string) {
    setWho(id);
    setPErrors({});
    const k = known.find((x) => x.id === id);
    if (k) {
      setPatient({ ...k.details });
      setRelationship(k.relationship === "SELF" ? "SELF" : (k.relationship as typeof relationship));
    } else setPatient(blankPatient(relationship === "SELF" ? email.trim().toLowerCase() : ""));
  }

  async function detailsNext() {
    const parsed = PatientInputSchema.safeParse(patient);
    if (!parsed.success) {
      setPErrors(fieldErrors(parsed.error));
      setMsg("Please check the highlighted fields.");
      return;
    }
    setPErrors({});
    setMsg("");
    setBusy(true);
    const r = await loadQuestionnaires();
    setBusy(false);
    if (!r.ok) {
      if (r.error === "HOLD_EXPIRED") return onHoldExpired();
      return setMsg(r.message);
    }
    setQs(r.data.questionnaires);
    setStep(4);
  }

  function questionsNext() {
    const errs: Record<string, Record<string, string>> = {};
    for (const q of qs ?? []) {
      const res = validateAnswers(q.sections, answers[q.versionId] ?? {}, ctx);
      if (!res.ok) errs[q.versionId] = res.errors;
    }
    setQErrors(errs);
    if (Object.keys(errs).length) {
      setMsg("Please answer the questions marked with an error.");
      return;
    }
    setMsg("");
    setStep(5);
  }

  async function upload(questionKey: string, file: File): Promise<UploadedFile | string> {
    const body = new FormData();
    body.set("questionKey", questionKey);
    const blob = await compressImage(file);
    body.set("file", blob, file.name);
    const r = await fetch("/api/uploads", { method: "POST", body });
    const j = (await r.json().catch(() => ({}))) as { id?: string; name?: string; size?: number; message?: string };
    if (!r.ok || !j.id) return j.message ?? "The file could not be uploaded.";
    const f = { id: j.id, name: j.name ?? file.name, size: j.size ?? 0 };
    setUploads((u) => ({ ...u, [f.id]: f }));
    return f;
  }

  function removeUpload(_q: string, id: string) {
    void fetch(`/api/uploads?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async function confirm() {
    const errs: Record<string, string> = {};
    if (!consents.privacy) errs.privacy = "Please confirm you have read the privacy notice.";
    if (!consents.terms) errs.terms = "Please accept the booking and cancellation terms.";
    if (!consents.comms) errs.comms = "We need to email you about this appointment.";
    if (!consents.health) errs.health = "Please confirm you understand how your health information is used.";
    setCErrors(errs);
    if (Object.keys(errs).length) return setMsg("Please tick the required boxes to continue.");
    setBusy(true);
    setMsg("");
    const r = await submit({
      patientMode: who === "new" ? "new" : "existing",
      existingPatientId: who === "new" ? undefined : who,
      relationship,
      patient,
      answers,
      uploadIds: Object.keys(uploads),
      consents,
      paymentChoice: payChoice,
    });
    if (!r.ok) {
      setBusy(false);
      if (r.error === "HOLD_EXPIRED") return onHoldExpired();
      if (r.error === "VALIDATION" && r.fields) {
        const pf = Object.fromEntries(Object.entries(r.fields).filter(([k]) => k.startsWith("patient.")).map(([k, v]) => [k.slice(8), v]));
        if (Object.keys(pf).length) {
          setPErrors(pf);
          setStep(3);
        }
      }
      return setMsg(r.message);
    }
    window.location.assign(r.data.redirect);
  }

  const groups = useMemo(() => {
    const list = date && avail ? (avail.slots[date] ?? []) : [];
    const g: [string, typeof list][] = [
      ["Morning", list.filter((s) => Number(s.t.slice(0, 2)) < 12)],
      ["Afternoon", list.filter((s) => Number(s.t.slice(0, 2)) >= 12 && Number(s.t.slice(0, 2)) < 17)],
      ["Evening (until 22:00)", list.filter((s) => Number(s.t.slice(0, 2)) >= 17)],
    ];
    return g.filter(([, l]) => l.length);
  }, [avail, date]);

  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <h1 ref={headRef} tabIndex={-1}>
        Book an appointment
      </h1>
      <p className="small" style={{ margin: "6px 0 14px" }}>
        Not an emergency service. Severe chest pain, difficulty breathing, stroke symptoms or heavy bleeding: call <a href="tel:112">112</a> or{" "}
        <a href="tel:999">999</a>. Questions? <a href={`tel:${p.clinicPhone.replace(/\s/g, "")}`}>Call {p.clinicPhone}</a>
      </p>
      <ol className="steps" aria-label="Booking progress">
        {STEPS.map((l, i) => (
          <li key={l} className={i + 1 < step ? "done" : i + 1 === step ? "on" : undefined} aria-current={i + 1 === step ? "step" : undefined}>
            <span className="sr-only">Step </span>
            {i + 1}. {l}
          </li>
        ))}
      </ol>
      {hold && step >= 3 ? <HoldTimer hold={hold} onExpire={onHoldExpired} onExtended={(e) => setHold({ ...hold, expiresAt: e })} /> : null}
      {msg ? (
        <p className="alert" role="alert">
          {msg}
        </p>
      ) : null}

      {step === 1 ? (
        <section aria-labelledby="st1">
          <h2 id="st1">Choose a service</h2>
          {p.services.map((s) => (
            <button
              key={s.slug}
              type="button"
              className={`opt${service?.slug === s.slug ? " sel" : ""}`}
              onClick={() => {
                setService(s);
                setDoctor("any");
                setSlot(null);
                setDate(null);
                setStep(2);
              }}
            >
              <span>
                <b>{s.name}</b>
                <br />
                <span className="mut small">
                  {s.durationMin} min{s.phoneOnly ? " · by phone" : ""}
                  {s.paymentMode === "CLINIC_ONLY" ? " · pay at clinic" : s.paymentMode === "ONLINE_ONLY" ? " · pay online" : " · pay online or at clinic"}
                </span>
                {s.eligibilityNote ? (
                  <>
                    <br />
                    <span className="small" style={{ color: "#7a4a00" }}>{s.eligibilityNote}</span>
                  </>
                ) : null}
              </span>
              <span className="price">{s.priceLabel}</span>
            </button>
          ))}
          <p className="note">
            <b>Medical card or GP visit card?</b> {p.medicalCardNote}
          </p>
        </section>
      ) : null}

      {step === 2 && service ? (
        <section aria-labelledby="st2">
          <p className="small">
            <button type="button" className="btn ghost sm" onClick={() => setStep(1)}>
              ← Change service
            </button>{" "}
            <b>{service.name}</b> · {service.priceLabel} · {service.durationMin} min
          </p>
          {multiDoctor ? (
            <div className="chipbar" role="group" aria-label="Doctor" style={{ marginBottom: 12 }}>
              {[{ id: "any", name: "Any available doctor" }, ...service.doctors].map((d) => (
                <button key={d.id} type="button" className={`fchip${doctor === d.id ? " on" : ""}`} aria-pressed={doctor === d.id} onClick={() => { setDoctor(d.id); setSlot(null); }}>
                  {d.name}
                </button>
              ))}
            </div>
          ) : service.doctors[0] ? (
            <p className="small mut">With {service.doctors[0].name}</p>
          ) : null}
          <h2 id="st2">Pick a time</h2>
          <p className="small mut">All times are Irish time.</p>
          {availErr ? <p className="alert">{availErr}</p> : null}
          {!avail && !availErr ? <p className="mut" role="status">Loading free times…</p> : null}
          {avail ? (
            <>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                <button type="button" className="btn ghost sm" disabled={from <= todayDublin()} onClick={() => setFrom(addDays(from, -10))}>
                  ‹ Earlier
                </button>
                <button type="button" className="btn ghost sm" onClick={() => setFrom(addDays(from, 10))}>
                  Later ›
                </button>
              </div>
              <div className="days" role="group" aria-label="Days">
                {avail.days.map((d) => (
                  <button key={d.date} type="button" className={`day${date === d.date ? " sel" : ""}`} disabled={!d.count} aria-pressed={date === d.date} onClick={() => { setDate(d.date); setSlot(null); }}>
                    {fmtDay(d.date)}
                    <br />
                    <span className="small">{d.count ? `${d.count} free` : "closed"}</span>
                  </button>
                ))}
              </div>
              {avail.days.every((d) => !d.count) ? (
                <p className="mut">No free times in these days. Try “Later”, or phone the clinic on {p.clinicPhone}.</p>
              ) : null}
              {groups.map(([label, list]) => (
                <div className="slotgroup" key={label}>
                  <h3>{label}</h3>
                  <div className="slots">
                    {list.map((s) => (
                      <button key={s.start} type="button" className={`slot${slot === s.start ? " sel" : ""}`} aria-pressed={slot === s.start} onClick={() => setSlot(s.start)}>
                        {s.t}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : null}
          <p style={{ marginTop: 18 }}>
            <button type="button" className="btn" disabled={!slot || busy} onClick={chooseSlot}>
              {busy ? "Holding your time…" : "Continue"}
            </button>
          </p>
        </section>
      ) : null}

      {step === 3 ? (
        <section aria-labelledby="st3">
          <div className="alert red" dangerouslySetInnerHTML={{ __html: p.emergencyHtml }} />
          <h2 id="st3">Your details</h2>
          {!verified ? (
            <div className="card">
              <p className="small mut" style={{ marginTop: 0 }}>
                New and returning patients: enter your email and we will send you a 6-digit code. Returning patients will not need to fill in their details again.
              </p>
              <label className="field" htmlFor="b-email">
                Email address
                <input id="b-email" type="email" autoComplete="email" value={email} disabled={codeSent} onChange={(e) => setEmail(e.target.value)} />
              </label>
              {!codeSent ? (
                <button type="button" className="btn" disabled={busy || !email.includes("@")} onClick={doSendCode}>
                  {busy ? "Sending…" : "Send my code"}
                </button>
              ) : (
                <>
                  <p className="note" role="status">We have sent a 6-digit code to that email if it can receive mail. It expires in 10 minutes.</p>
                  {devCode ? (
                    <p className="testbar" role="status" style={{ borderRadius: 12 }}>
                      Development mode: no email was sent. Your code is <b data-testid="dev-otp">{devCode}</b>
                    </p>
                  ) : null}
                  <label className="field" htmlFor="b-code">
                    6-digit code
                    <input
                      id="b-code"
                      ref={codeRef}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]*"
                      value={code}
                      aria-invalid={!!codeErr}
                      aria-describedby={codeErr ? "b-code-e" : undefined}
                      onChange={(e) => {
                        setCodeErr("");
                        // Accepts a pasted "123 456" or "123-456": digits only, first 6.
                        setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && code.length === 6) void doVerify();
                      }}
                    />
                    {codeErr ? (
                      <span className="ferr" id="b-code-e" role="alert">
                        {codeErr}
                      </span>
                    ) : null}
                  </label>
                  <div className="row">
                    <button type="button" className="btn" disabled={busy || code.length !== 6} onClick={doVerify}>
                      {busy ? "Checking…" : "Confirm code"}
                    </button>
                    <button type="button" className="btn ghost sm" disabled={busy || cooldown > 0} onClick={doSendCode}>
                      {cooldown > 0 ? `Resend code (${cooldown}s)` : "Resend code"}
                    </button>
                    <button type="button" className="btn ghost sm" onClick={() => { setCodeSent(false); setCode(""); setDevCode(null); }}>
                      Use a different email
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {known.length ? (
                <fieldset className="card">
                  <legend style={{ fontSize: "1.05rem" }}>Welcome back. Who is this appointment for?</legend>
                  <div className="radios">
                    {known.map((k) => (
                      <label key={k.id}>
                        <input type="radio" name="who" checked={who === k.id} onChange={() => pickWho(k.id)} />
                        {k.preferredName || k.firstName} {k.lastName}
                      </label>
                    ))}
                    <label>
                      <input type="radio" name="who" checked={who === "new"} onChange={() => pickWho("new")} />
                      Someone else
                    </label>
                  </div>
                  <p className="small mut" style={{ marginBottom: 0 }}>Check and update the details below if anything has changed.</p>
                </fieldset>
              ) : null}
              {who === "new" ? (
                <fieldset>
                  <legend>Who is the patient?</legend>
                  <div className="radios">
                    {(
                      [
                        ["SELF", "Me"],
                        ["PARENT", "My child"],
                        ["CARER", "Someone I care for"],
                        ["OTHER", "Someone else"],
                      ] as const
                    ).map(([v, l]) => (
                      <label key={v}>
                        <input
                          type="radio"
                          name="rel"
                          checked={relationship === v}
                          onChange={() => {
                            setRelationship(v);
                            if (v === "SELF") setPatient((pp) => ({ ...pp, email: email.trim().toLowerCase() }));
                          }}
                        />
                        {l}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <div className="card">
                <PatientForm values={patient} set={(k, v) => setPatient((pp) => ({ ...pp, [k]: v }))} errors={pErrors} medicalCardNote={p.medicalCardNote} />
                <p className="small mut">
                  We use these details to provide your care. See our <Link href="/privacy">privacy notice</Link>.
                </p>
              </div>
              <p style={{ marginTop: 16 }}>
                <button type="button" className="btn" disabled={busy} onClick={detailsNext}>
                  {busy ? "Please wait…" : "Continue to health questions"}
                </button>
              </p>
            </>
          )}
        </section>
      ) : null}

      {step === 4 ? (
        <section aria-labelledby="st4">
          <h2 id="st4">Health questions</h2>
          <div className="note" dangerouslySetInnerHTML={{ __html: p.introHtml }} />
          {qs && qs.length === 0 ? <p className="mut">No questions for this appointment. The doctor will ask anything needed at your visit.</p> : null}
          {(qs ?? []).map((q) => (
            <div key={q.versionId}>
              {qs && qs.length > 1 ? <h3 style={{ margin: "14px 0 8px" }}>{q.title}</h3> : null}
              <QuestionnaireForm
                idPrefix={q.versionId}
                sections={q.sections}
                answers={answers[q.versionId] ?? {}}
                ctx={ctx}
                errors={qErrors[q.versionId]}
                clinicPhone={p.clinicPhone}
                onChange={(key, value: AnswerValue | undefined) =>
                  setAnswers((a) => {
                    const cur = { ...(a[q.versionId] ?? {}) };
                    if (value === undefined) delete cur[key];
                    else cur[key] = value;
                    return { ...a, [q.versionId]: cur };
                  })
                }
                onUpload={upload}
                onRemoveUpload={removeUpload}
                uploadedNames={uploads}
              />
            </div>
          ))}
          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="btn ghost" onClick={() => setStep(3)}>
              Back
            </button>
            <button type="button" className="btn" onClick={questionsNext}>
              Continue
            </button>
          </div>
        </section>
      ) : null}

      {step === 5 && service && hold ? (
        <section aria-labelledby="st5">
          <h2 id="st5">Confirm and pay</h2>
          <div className="card">
            <dl className="kv">
              <dt>Service</dt>
              <dd>{service.name}</dd>
              <dt>When</dt>
              <dd>{fmtWhen(hold.startsAt)} (Irish time)</dd>
              <dt>Doctor</dt>
              <dd>{hold.doctorName}</dd>
              <dt>Patient</dt>
              <dd>
                {String(patient.firstName ?? "")} {String(patient.lastName ?? "")}
              </dd>
              <dt>Price</dt>
              <dd>{medicalCard ? "Confirmed by the clinic (not charged online)" : service.priceLabel}</dd>
            </dl>
          </div>
          <div className="alert red" style={{ marginTop: 14 }} dangerouslySetInnerHTML={{ __html: p.emergencyHtml }} />
          <h3 style={{ margin: "16px 0 8px" }}>Payment</h3>
          {canOnline ? (
            <button type="button" className={`opt${payChoice === "ONLINE" ? " sel" : ""}`} aria-pressed={payChoice === "ONLINE"} onClick={() => setPayChoice("ONLINE")}>
              <span>
                <b>Pay online now</b>
                <br />
                <span className="mut small">Card · Apple Pay · Google Pay (secured by Stripe)</span>
              </span>
              <span className="price">{service.priceLabel}</span>
            </button>
          ) : null}
          {canClinic ? (
            <button type="button" className={`opt${payChoice === "CLINIC" ? " sel" : ""}`} aria-pressed={payChoice === "CLINIC"} onClick={() => setPayChoice("CLINIC")}>
              <span>
                <b>{medicalCard ? "Medical card / GP visit card" : "Pay at the clinic"}</b>
                <br />
                <span className="mut small">{medicalCard ? "Nothing is charged online. The clinic confirms the fee." : "Pay at reception when you arrive"}</span>
              </span>
            </button>
          ) : null}
          {p.mocked && payChoice === "ONLINE" ? <p className="testbar">TEST MODE: no real payment will be taken.</p> : null}
          <fieldset style={{ marginTop: 14 }}>
            <legend>Please confirm</legend>
            {(
              [
                ["privacy", <>I have read the <Link href="/privacy" target="_blank">privacy notice</Link></>],
                ["terms", <>I accept the <Link href="/terms" target="_blank">booking terms</Link> and <Link href="/cancellation-policy" target="_blank">cancellation policy</Link>: {p.cancellationText}</>],
                ["comms", <>I agree to receive emails about this appointment (confirmation, reminders and changes)</>],
                ["health", <>I understand my health answers are used by the clinical team to prepare for and provide my care, and are never sent by email</>],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="chk">
                  <input
                    type="checkbox"
                    checked={consents[k]}
                    aria-invalid={!!cErrors[k]}
                    aria-describedby={cErrors[k] ? `c-${k}-e` : undefined}
                    onChange={(e) => setConsents((c) => ({ ...c, [k]: e.target.checked }))}
                  />
                  <span>
                    {label} <span aria-hidden="true">*</span>
                  </span>
                </label>
                {cErrors[k] ? <span className="ferr" id={`c-${k}-e`}>{cErrors[k]}</span> : null}
              </div>
            ))}
          </fieldset>
          <div className="card" style={{ background: "#f7f8fb", boxShadow: "none", padding: "8px 16px", marginTop: 6 }}>
            <label className="chk">
              <input type="checkbox" checked={consents.marketing} onChange={(e) => setConsents((c) => ({ ...c, marketing: e.target.checked }))} />
              <span>Optional: send me occasional clinic news by email. You can unsubscribe at any time.</span>
            </label>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="btn ghost" onClick={() => setStep(4)}>
              Back
            </button>
            <button type="button" className="btn" disabled={busy} onClick={confirm}>
              {busy ? "Please wait…" : payChoice === "ONLINE" ? "Continue to secure payment" : "Confirm booking"}
            </button>
          </div>
        </section>
      ) : null}

      {step >= 3 && hold ? (
        <p style={{ marginTop: 22 }}>
          <button
            type="button"
            className="btn ghost sm"
            onClick={async () => {
              await releaseHold();
              setHold(null);
              setStep(2);
              setSlot(null);
            }}
          >
            Choose a different time
          </button>
        </p>
      ) : null}
    </div>
  );
}

function HoldTimer({ hold, onExpire, onExtended }: { hold: HoldView; onExpire: () => void; onExtended: (iso: string) => void }) {
  const [left, setLeft] = useState(() => Math.max(0, Math.floor((Date.parse(hold.expiresAt) - Date.now()) / 1000)));
  const [extended, setExtended] = useState(false);
  useEffect(() => {
    const t = setInterval(() => {
      const s = Math.max(0, Math.floor((Date.parse(hold.expiresAt) - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(t);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [hold.expiresAt, onExpire]);
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <div className="hold">
      We are holding <b>{fmtWhen(hold.startsAt)}</b> for you for <b aria-hidden="true">{mm}:{ss}</b>
      <span className="sr-only" aria-live="polite">{left % 60 === 0 ? `${mm} minutes left` : ""}</span>.
      {left < 300 && !extended ? (
        <>
          {" "}
          <button
            type="button"
            className="btn ghost sm"
            onClick={async () => {
              const r = await extendMyHold();
              if (r.ok) {
                setExtended(true);
                onExtended(r.data.expiresAt);
              }
            }}
          >
            I need more time
          </button>
        </>
      ) : null}
    </div>
  );
}
