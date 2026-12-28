"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  extendMyHold,
  forgetDevice,
  holdSlot,
  loadMyDetails,
  loadQuestionnaires,
  submit,
  type HoldView,
} from "./actions";
import { QuestionnaireForm, type UploadedFile } from "@/components/booking/QuestionnaireForm";
import { ErrorSummary, type SummaryItem } from "@/components/booking/ErrorSummary";
import { PatientForm, type PatientValues } from "@/components/booking/PatientForm";
import { PatientInputSchema, fieldErrors } from "@/lib/schemas/patient";
import { ageBand, validateAnswers } from "@/lib/questionnaire/evaluate";
import type { AnswerValue, Answers } from "@/lib/schemas/questionnaire";
import type { KnownPatientSummary } from "@/server/domain/patients";
import type { ResolvedQuestionnaire } from "@/server/domain/questionnaires/resolve";
import { ageOn, dobLabel, fmtDateStr } from "@/lib/time";
import { coverLabel, isFromPrice, telHref } from "@/lib/format";

/** Largest upload the hosting platform accepts in one request (4.5 MB limit, with headroom). */
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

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
  restored: HoldView | null;
  known: KnownPatientSummary | null;
  againToken?: string;
  emergencyHtml: string;
  introHtml: string;
  medicalCardNote: string;
  cancellationText: string;
  clinicPhone: string;
  mocked: boolean;
  /** Set when both booking routes are on: links registered patients to Pippo. */
  pippoUrl?: string;
  notice?: string;
}

interface Avail {
  days: { date: string; count: number; open?: boolean }[];
  slots: Record<string, { t: string; start: string; doctors: string[] }[]>;
}

type Relationship = "SELF" | "PARENT" | "GUARDIAN" | "CARER" | "SPOUSE_PARTNER" | "OTHER";
const STEPS = ["Service", "Time", "Your details", "Health questions", "Confirm & pay"];
const STEPS_SHORT = ["Service", "Time", "Details", "Questions", "Pay"];
const todayDublin = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());
const fmtDay = (d: string) =>
  new Intl.DateTimeFormat("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${d}T12:00:00Z`));
const fmtWhen = (iso: string) =>
  new Intl.DateTimeFormat("en-IE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Europe/Dublin",
  }).format(new Date(iso));
const addDays = (d: string, n: number) =>
  new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const blankPatient = (): PatientValues => ({ coverType: "NONE", interpreterRequired: false });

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
  const initialService =
    p.services.find((s) => s.slug === p.initial.service) ??
    (p.restored ? p.services.find((s) => s.slug === p.restored?.serviceSlug) : undefined);
  const [step, setStep] = useState(p.restored ? 3 : initialService ? 2 : 1);
  const [maxStep, setMaxStep] = useState(p.restored ? 3 : initialService ? 2 : 1);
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
  // details
  const [known, setKnown] = useState<KnownPatientSummary | null>(p.known);
  const [useKnown, setUseKnown] = useState<boolean>(!!p.known);
  const [editingKnown, setEditingKnown] = useState(false);
  const [relationship, setRelationship] = useState<Relationship>("SELF");
  const [patient, setPatient] = useState<PatientValues>(blankPatient());
  const [pErrors, setPErrors] = useState<Record<string, string>>({});
  const [remember, setRemember] = useState(false);
  // questionnaires
  const [qs, setQs] = useState<ResolvedQuestionnaire[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answers>>({});
  const [qErrors, setQErrors] = useState<Record<string, Record<string, string>>>({});
  const [uploads, setUploads] = useState<Record<string, UploadedFile>>({});
  // confirm
  const [consents, setConsents] = useState({
    emergency: false,
    privacy: false,
    terms: false,
    comms: false,
    health: false,
    marketing: false,
  });
  const [cErrors, setCErrors] = useState<Record<string, string>>({});
  const [payChoice, setPayChoice] = useState<"ONLINE" | "CLINIC">("ONLINE");
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // D-12: focus moves to the error summary at the top of the step (ErrorSummary).
  // D-09: keep typed registration details across a refresh during this booking (this tab only).
  // Health answers are never stored in the browser.
  const DRAFT_KEY = "rm_booking_details";
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as { patient?: PatientValues; relationship?: Relationship };
        if (d.patient) setPatient((cur) => (Object.keys(cur).length <= 2 ? { ...cur, ...d.patient } : cur));
        if (d.relationship) setRelationship(d.relationship);
      }
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    try {
      if (Object.keys(patient).length > 2)
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ patient, relationship }));
    } catch {
      /* storage unavailable */
    }
  }, [patient, relationship]);

  // Design 322: warn before the tab closes on a half-made booking. Cleared just before redirecting.
  const leaving = useRef(false);
  useEffect(() => {
    if (step < 3) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (leaving.current) return;
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [step]);

  const go = (n: number) => {
    setStep(n);
    setMaxStep((m) => Math.max(m, n));
  };
  const usingKnownDetails = useKnown && !!known && !editingKnown;
  const multiDoctor = (service?.doctors.length ?? 0) >= 2;
  const sex = usingKnownDetails
    ? known.sexAtBirth
    : typeof patient.sexAtBirth === "string"
      ? patient.sexAtBirth
      : undefined;
  const dob = usingKnownDetails
    ? known.dateOfBirth
    : typeof patient.dateOfBirth === "string"
      ? patient.dateOfBirth
      : "";
  const ctx = useMemo(
    () => ({
      sexAtBirth: sex,
      ageYears: /^\d{4}-\d{2}-\d{2}$/.test(dob) ? ageOn(dob, todayDublin()) : undefined,
      ageBand: /^\d{4}-\d{2}-\d{2}$/.test(dob) ? ageBand(ageOn(dob, todayDublin())) : undefined,
    }),
    [sex, dob],
  );
  const medicalCard =
    !usingKnownDetails && (patient.coverType === "MEDICAL_CARD" || patient.coverType === "GP_VISIT_CARD");
  const canOnline =
    !!service && service.priceCents > 0 && service.paymentMode !== "CLINIC_ONLY" && !medicalCard;
  const canClinic =
    !!service && (service.paymentMode !== "ONLINE_ONLY" || medicalCard || service.priceCents === 0);

  useEffect(() => {
    if (!canOnline && canClinic) setPayChoice("CLINIC");
    else if (canOnline && !canClinic) setPayChoice("ONLINE");
  }, [canOnline, canClinic]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headRef.current?.focus();
  }, [step]);

  // Availability for the time step (always live, never cached).
  useEffect(() => {
    if (step !== 2 || !service) return;
    let alive = true;
    setAvail(null);
    setAvailErr("");
    fetch(`/api/availability?service=${service.slug}&doctor=${doctor}&from=${from}&days=10`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? (r.json() as Promise<Avail>) : Promise.reject(new Error())))
      .then((d) => {
        if (!alive) return;
        setAvail(d);
        setDate((cur) =>
          cur && d.slots[cur]?.length ? cur : (d.days.find((x) => x.count > 0)?.date ?? null),
        );
      })
      .catch(
        () => alive && setAvailErr("Free times could not be loaded. Please try again or phone the clinic."),
      );
    return () => {
      alive = false;
    };
  }, [step, service, doctor, from, reload]);

  const onHoldExpired = useCallback(() => {
    setHold(null);
    setSlot(null);
    setStep(2);
    setReload((n) => n + 1);
    setMsg("Your held time was released because the time limit ran out. Please pick another time.");
  }, []);

  function serviceKeys(e: React.KeyboardEvent<HTMLDivElement>) {
    const radios = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    const i = radios.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const next =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? (i + 1) % radios.length
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? (i - 1 + radios.length) % radios.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? radios.length - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    radios.forEach((r, k) => (r.tabIndex = k === next ? 0 : -1));
    radios[next]?.focus();
  }

  async function chooseSlot() {
    if (!service || !slot) return;
    setBusy(true);
    setMsg("");
    // Holding a new time automatically releases this browser's previous hold.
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
    go(3);
  }

  async function updateKnown() {
    setBusy(true);
    const r = await loadMyDetails(p.againToken);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.message);
      setKnown(null);
      setUseKnown(false);
      return;
    }
    setPatient({ ...blankPatient(), ...r.data });
    setEditingKnown(true);
  }

  // Persona 2: a recognised adult booking for their child gets the guardian fields filled in
  // from their own stored details (only ever for the recognised device / Book-again patient).
  async function bookForSomeoneElse() {
    setUseKnown(false);
    setRelationship((r) => (r === "SELF" ? "PARENT" : r));
    const r = await loadMyDetails(p.againToken);
    if (!r.ok) return;
    const d = r.data;
    const str = (k: string) => {
      const v = d[k];
      return typeof v === "string" ? v : "";
    };
    setPatient((pp) => ({
      ...pp,
      guardianName: pp.guardianName || `${str("firstName")} ${str("lastName")}`.trim(),
      guardianPhone: pp.guardianPhone || str("mobile"),
      guardianEmail: pp.guardianEmail || str("email"),
      email: pp.email || str("email"),
      addressLine1: pp.addressLine1 || str("addressLine1"),
      addressLine2: pp.addressLine2 || str("addressLine2"),
      town: pp.town || str("town"),
      county: pp.county || str("county"),
      eircode: pp.eircode || str("eircode"),
    }));
  }

  async function notMe() {
    if (known?.source === "device") await forgetDevice();
    setKnown(null);
    setUseKnown(false);
    setEditingKnown(false);
    setPatient(blankPatient());
  }

  async function detailsNext() {
    if (!usingKnownDetails) {
      const parsed = PatientInputSchema.safeParse(patient);
      if (!parsed.success) {
        setPErrors(fieldErrors(parsed.error));
        return;
      }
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
    go(4);
  }

  function questionsNext() {
    const errs: Record<string, Record<string, string>> = {};
    for (const q of qs ?? []) {
      const res = validateAnswers(q.sections, answers[q.versionId] ?? {}, ctx);
      if (!res.ok) errs[q.versionId] = res.errors;
    }
    setQErrors(errs);
    if (Object.keys(errs).length) {
      return;
    }
    setMsg("");
    go(5);
  }

  async function upload(questionKey: string, file: File): Promise<UploadedFile | string> {
    const body = new FormData();
    body.set("questionKey", questionKey);
    const ready = await compressImage(file);
    // Hosting refuses request bodies over 4.5 MB, so check here and say so plainly.
    if (ready.size > MAX_UPLOAD_BYTES)
      return "Files must be 4 MB or smaller. Try a photo of the page, or bring the document to your appointment.";
    body.set("file", ready, file.name);
    const r = await fetch("/api/uploads", { method: "POST", body });
    if (r.status === 413)
      return "Files must be 4 MB or smaller. Try a photo of the page, or bring the document to your appointment.";
    const j = (await r.json().catch(() => ({}))) as {
      id?: string;
      name?: string;
      size?: number;
      message?: string;
    };
    if (!r.ok || !j.id) return j.message ?? "The file could not be uploaded.";
    const f = { id: j.id, name: j.name ?? file.name, size: j.size ?? 0 };
    setUploads((u) => ({ ...u, [f.id]: f }));
    return f;
  }

  async function confirm() {
    const errs: Record<string, string> = {};
    if (!consents.emergency)
      errs.emergency = "Please confirm you understand this booking service is not for emergencies.";
    if (!consents.privacy) errs.privacy = "Please confirm you have read the privacy notice.";
    if (!consents.terms) errs.terms = "Please accept the booking and cancellation terms.";
    if (!consents.comms) errs.comms = "We need to email you about this appointment.";
    if (!consents.health) errs.health = "Please confirm you understand how your health information is used.";
    setCErrors(errs);
    if (Object.keys(errs).length) {
      return;
    }
    setBusy(true);
    setMsg("");
    const r = await submit({
      relationship,
      useKnown: useKnown && !!known,
      againToken: p.againToken,
      patient: usingKnownDetails ? undefined : patient,
      answers,
      uploadIds: Object.keys(uploads),
      consents,
      paymentChoice: payChoice,
      remember,
    });
    if (!r.ok) {
      setBusy(false);
      if (r.error === "HOLD_EXPIRED") return onHoldExpired();
      if (r.error === "VALIDATION" && r.fields) {
        const pf = Object.fromEntries(
          Object.entries(r.fields)
            .filter(([k]) => k.startsWith("patient."))
            .map(([k, v]) => [k.slice(8), v]),
        );
        if (Object.keys(pf).length) {
          setPErrors(pf);
          setStep(3);
        }
      }
      return setMsg(r.message);
    }
    // Keep the typed details while the patient is on the payment page: if they cancel there,
    // they come back to step 3 with the form still filled. The appointment page clears the
    // draft once the booking is confirmed (ClearBookingDraft).
    if (/\/appointment\//.test(r.data.redirect)) {
      try {
        sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
    }
    leaving.current = true;
    window.location.assign(r.data.redirect);
  }

  // Persona 10: keep the selected day visible in the scrolling day strip on phones.
  const daysRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    daysRef.current
      ?.querySelector<HTMLElement>(".day.sel")
      ?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [date, avail]);

  const groups = useMemo(() => {
    const list = date && avail ? (avail.slots[date] ?? []) : [];
    const h = (t: string) => Number(t.slice(0, 2));
    return (
      [
        ["Morning", list.filter((s) => h(s.t) < 12)],
        ["Afternoon", list.filter((s) => h(s.t) >= 12 && h(s.t) < 17)],
        ["Evening (until 22:00)", list.filter((s) => h(s.t) >= 17)],
      ] as const
    ).filter(([, l]) => l.length);
  }, [avail, date]);

  // Persona 3: one error summary per step, with links to each field.
  const FIELD_LABELS: Record<string, string> = {
    firstName: "First name",
    lastName: "Surname",
    dateOfBirth: "Date of birth",
    sexAtBirth: "Sex at birth",
    mobile: "Mobile number",
    email: "Email address",
    addressLine1: "Address line 1",
    town: "Town or city",
    eircode: "Eircode",
    guardianName: "Guardian name",
    guardianRelationship: "Relationship to patient",
    guardianPhone: "Guardian phone",
    guardianEmail: "Guardian email",
    emergencyContactPhone: "Emergency contact number",
    coverDetails: "Card or policy number",
  };
  const detailsSummary: SummaryItem[] = Object.entries(pErrors).map(([k, v]) => ({
    target: `p-${k}`,
    text: `${FIELD_LABELS[k] ?? k}: ${v}`,
  }));
  const questionsSummary: SummaryItem[] = (qs ?? []).flatMap((q) =>
    Object.entries(qErrors[q.versionId] ?? {}).map(([k, v]) => {
      const label = q.sections.flatMap((s) => s.questions).find((x) => x.key === k)?.label ?? k;
      return {
        target: `${q.versionId}-${k}`,
        text: `${label.length > 70 ? `${label.slice(0, 67)}…` : label}: ${v}`,
      };
    }),
  );
  const consentSummary: SummaryItem[] = Object.entries(cErrors).map(([k, v]) => ({
    target: `c-${k}`,
    text: v,
  }));

  const stepEnabled = (n: number) => n < step || (n <= maxStep && (n <= 2 || !!hold));

  return (
    <div className="wrap" style={{ maxWidth: 720 }}>
      <h1 ref={headRef} tabIndex={-1}>
        Book an appointment
      </h1>
      <p className="small" style={{ margin: "6px 0 14px" }}>
        Questions? Call <a href={telHref(p.clinicPhone)}>{p.clinicPhone}</a>
        {p.pippoUrl ? (
          <>
            {" · "}Registered patient?{" "}
            <a href={p.pippoUrl} target="_blank" rel="noopener noreferrer">
              Use Pippo
            </a>
          </>
        ) : null}
      </p>
      <nav aria-label="Booking progress">
        <p className="stepnow" aria-hidden="true">
          <span>
            Step {step} of {STEPS.length}: <b>{STEPS[step - 1]}</b>
          </span>
          <span className="stepbar">
            <i style={{ width: `${(step / STEPS.length) * 100}%` }} />
          </span>
        </p>
        <ol className="steps">
          {STEPS.map((l, i) => {
            const n = i + 1;
            const cls = n < step ? "done" : n === step ? "on" : undefined;
            return (
              <li
                key={l}
                className={cls}
                aria-current={n === step ? "step" : undefined}
                style={{ padding: 0 }}
              >
                <button
                  type="button"
                  disabled={!stepEnabled(n) || n === step}
                  onClick={() => setStep(n)}
                  style={{
                    all: "unset",
                    display: "block",
                    width: "100%",
                    padding: "9px 2px",
                    cursor: stepEnabled(n) && n !== step ? "pointer" : "default",
                    borderRadius: 999,
                  }}
                  aria-label={`Step ${n}: ${l}${n < step ? " (completed, go back)" : ""}`}
                >
                  <span className="step-full">
                    {n}. {l}
                  </span>
                  <span className="step-short" aria-hidden="true">
                    {n}. {STEPS_SHORT[i]}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {hold && step >= 3 ? (
        <HoldTimer
          hold={hold}
          onExpire={onHoldExpired}
          onExtended={(e) => setHold({ ...hold, expiresAt: e })}
          onChangeTime={() => setStep(2)}
        />
      ) : null}
      {msg ? (
        <p className="alert" role="alert">
          {msg}
        </p>
      ) : null}

      {step === 1 ? (
        <section aria-labelledby="st1">
          <div className="alert red" dangerouslySetInnerHTML={{ __html: p.emergencyHtml }} />
          <h2 id="st1">Choose a service</h2>
          {/* Persona 7: roving focus. Arrow keys, Home and End move between services; Enter or Space chooses. */}
          <div role="radiogroup" aria-labelledby="st1" onKeyDown={serviceKeys}>
            {p.services.map((s, si) => {
              const pay =
                s.paymentMode === "CLINIC_ONLY"
                  ? "pay at clinic"
                  : s.paymentMode === "ONLINE_ONLY"
                    ? "pay online"
                    : "pay online or at clinic";
              return (
                <button
                  key={s.slug}
                  type="button"
                  role="radio"
                  aria-checked={service?.slug === s.slug}
                  tabIndex={(service ? service.slug === s.slug : si === 0) ? 0 : -1}
                  aria-label={`${s.name}, ${s.durationMin} minutes, ${s.priceLabel}${s.phoneOnly ? ", by phone" : ""}, ${pay}`}
                  className={`opt${service?.slug === s.slug ? " sel" : ""}`}
                  onClick={() => {
                    if (service?.slug !== s.slug) {
                      setDoctor("any");
                      setSlot(null);
                      setDate(null);
                    }
                    setService(s);
                    // UX audit (B50): keep the chosen service in the address so a reload or a
                    // shared link opens at the time step for it.
                    try {
                      const u = new URL(window.location.href);
                      u.searchParams.set("service", s.slug);
                      window.history.replaceState(window.history.state, "", u);
                    } catch {
                      /* ignore */
                    }
                    go(2);
                  }}
                >
                  <span aria-hidden="true">
                    <b>{s.name}</b>
                    <br />
                    <span className="mut small">
                      {s.durationMin} min{s.phoneOnly ? " · by phone" : ""} · {pay}
                    </span>
                    {s.eligibilityNote ? (
                      <>
                        <br />
                        <span className="small" style={{ color: "#7a4a00" }}>
                          {s.eligibilityNote}
                        </span>
                      </>
                    ) : null}
                  </span>
                  <span className="price" aria-hidden="true">
                    {s.priceLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="note">
            <b>Medical card or GP visit card?</b> {p.medicalCardNote}
          </p>
        </section>
      ) : null}

      {step === 2 && service ? (
        <section aria-labelledby="st2">
          <div className="svcsum">
            <div>
              <b>{service.name}</b>
              <small>
                {service.priceLabel} · {service.durationMin} min
                {!multiDoctor && service.doctors[0] ? ` · with ${service.doctors[0].name}` : ""}
              </small>
            </div>
            <button type="button" className="linkbtn" onClick={() => setStep(1)}>
              Change
            </button>
          </div>
          {multiDoctor ? (
            <div className="chipbar" role="group" aria-label="Doctor" style={{ marginBottom: 12 }}>
              {[{ id: "any", name: "Any available doctor" }, ...service.doctors].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`fchip${doctor === d.id ? " on" : ""}`}
                  aria-pressed={doctor === d.id}
                  onClick={() => {
                    setDoctor(d.id);
                    setSlot(null);
                  }}
                >
                  {d.name}
                </button>
              ))}
            </div>
          ) : null}
          <h2 id="st2">Pick a time</h2>
          <p className="small mut">
            All times are Irish time.
            {hold ? ` You are holding ${fmtWhen(hold.startsAt)}; choosing a new time releases it.` : ""}
          </p>
          {availErr ? <p className="alert">{availErr}</p> : null}
          {!avail && !availErr ? (
            <p className="mut" role="status">
              Loading free times…
            </p>
          ) : null}
          {avail ? (
            <>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                <button
                  type="button"
                  className="btn ghost sm"
                  disabled={from <= todayDublin()}
                  onClick={() => setFrom(addDays(from, -10))}
                >
                  ‹ Earlier
                </button>
                <button type="button" className="btn ghost sm" onClick={() => setFrom(addDays(from, 10))}>
                  Later ›
                </button>
              </div>
              <div className="days" role="group" aria-label="Days" ref={daysRef}>
                {/* UX audit (B09): closed days stay in the strip, greyed and labelled "closed",
                    so patients can see at a glance which days the clinic is shut. */}
                {avail.days.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    className={`day${date === d.date ? " sel" : ""}`}
                    disabled={!d.count}
                    aria-pressed={date === d.date}
                    onClick={() => {
                      setDate(d.date);
                      setSlot(null);
                    }}
                  >
                    {fmtDay(d.date)}
                    <br />
                    <span className="small">{d.count ? `${d.count} free` : d.open ? "full" : "closed"}</span>
                  </button>
                ))}
              </div>
              {avail.days.every((d) => !d.count) ? (
                <p className="mut">
                  No free times in these days. Try “Later”, or phone the clinic on {p.clinicPhone}.
                </p>
              ) : null}
              {date && groups.length ? (
                // Persona 10: the full date above the times, so the chosen day is clear on a phone.
                <h3 style={{ margin: "12px 0 4px" }} aria-live="polite">
                  {fmtDateStr(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                </h3>
              ) : null}
              {groups.map(([label, list]) => (
                <div className="slotgroup" key={label}>
                  <h3>{label}</h3>
                  <div className="slots">
                    {list.map((s) => (
                      <button
                        key={s.start}
                        type="button"
                        className={`slot${slot === s.start ? " sel" : ""}`}
                        aria-pressed={slot === s.start}
                        onClick={() => setSlot(s.start)}
                      >
                        {s.t}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : null}
          <p className="row stickycta" style={{ marginTop: 18 }}>
            <button type="button" className="btn" disabled={!slot || busy} onClick={chooseSlot}>
              {busy ? "Holding your time…" : "Continue"}
            </button>
            {hold ? (
              <button type="button" className="btn ghost" onClick={() => setStep(3)}>
                Keep {fmtWhen(hold.startsAt)}
              </button>
            ) : null}
          </p>
        </section>
      ) : null}

      {step === 3 ? (
        <section aria-labelledby="st3">
          <h2 id="st3">Your details</h2>
          <ErrorSummary items={detailsSummary} />
          {known && useKnown && !editingKnown ? (
            <div className="card">
              <p style={{ marginTop: 0 }}>
                <b>
                  Welcome back, {known.firstName} {known.lastName}
                </b>
                <br />
                <span className="small mut">
                  {known.maskedEmail} · {known.maskedMobile}
                </span>
              </p>
              <fieldset>
                <legend>Who is this appointment for?</legend>
                <div className="radios">
                  <label>
                    <input type="radio" name="who" checked={useKnown} onChange={() => setUseKnown(true)} />{" "}
                    {known.firstName}
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="who"
                      checked={!useKnown}
                      onChange={() => void bookForSomeoneElse()}
                    />{" "}
                    Someone else
                  </label>
                </div>
              </fieldset>
              <div className="row">
                <button type="button" className="btn ghost sm" disabled={busy} onClick={updateKnown}>
                  Update my details
                </button>
                <button type="button" className="btn ghost sm" onClick={notMe}>
                  {known.source === "device"
                    ? "Not you? Forget this device"
                    : "Not you? Enter different details"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {known && useKnown && editingKnown ? (
                <p className="note">Check and update your details below.</p>
              ) : (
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
                          onChange={() => setRelationship(v)}
                        />
                        {l}
                      </label>
                    ))}
                  </div>
                  {relationship !== "SELF" ? (
                    <p className="small mut">
                      Enter the patient&apos;s details. Emails go to the guardian email if you give one,
                      otherwise to the patient email.
                    </p>
                  ) : null}
                </fieldset>
              )}
              <div className="card">
                <PatientForm
                  values={patient}
                  set={(k, v) => setPatient((pp) => ({ ...pp, [k]: v }))}
                  errors={pErrors}
                  medicalCardNote={p.medicalCardNote}
                />
                <p className="small mut">
                  We use these details to provide your care. See our{" "}
                  <Link href="/privacy">privacy notice</Link>.
                </p>
              </div>
            </>
          )}
          {!(known?.source === "device" && useKnown) ? (
            <label className="chk" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span>
                Remember my details on this device (optional, for 90 days; you can clear it at any time).
                Don&apos;t tick this on a shared computer.
              </span>
            </label>
          ) : null}
          <p className="stickycta" style={{ marginTop: 16 }}>
            <button type="button" className="btn" disabled={busy} onClick={detailsNext}>
              {busy ? "Please wait…" : "Continue to health questions"}
            </button>
          </p>
        </section>
      ) : null}

      {step === 4 ? (
        <section aria-labelledby="st4">
          <h2 id="st4">Health questions</h2>
          <ErrorSummary
            items={questionsSummary}
            title={`Please check ${questionsSummary.length} answer${questionsSummary.length === 1 ? "" : "s"}`}
          />
          <div className="alert red" dangerouslySetInnerHTML={{ __html: p.emergencyHtml }} />
          <div className="note">
            <div dangerouslySetInnerHTML={{ __html: p.introHtml }} />
            <p style={{ margin: "8px 0 0" }}>
              <b>Your answers are not reviewed in real time.</b> If you feel very unwell now, do not wait for
              your appointment: call 112 or 999.
            </p>
          </div>
          {qs && qs.length === 0 ? (
            <p className="mut">
              No questions for this appointment. The doctor will ask anything needed at your visit.
            </p>
          ) : null}
          {(qs ?? []).map((q, qi) => (
            <div key={q.versionId}>
              {/* Persona 9: internal questionnaire names stay in the admin; patients see a neutral heading. */}
              {qs && qs.length > 1 ? (
                <h3 style={{ margin: "14px 0 8px" }}>
                  Part {qi + 1} of {qs.length}
                </h3>
              ) : null}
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
                onRemoveUpload={(_k, id) =>
                  void fetch(`/api/uploads?id=${encodeURIComponent(id)}`, { method: "DELETE" })
                }
                uploadedNames={uploads}
              />
            </div>
          ))}
          <div className="row stickycta" style={{ marginTop: 16 }}>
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
          <ErrorSummary items={consentSummary} />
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
                {usingKnownDetails
                  ? `${known.firstName} ${known.lastName}`
                  : `${String(patient.firstName ?? "")} ${String(patient.lastName ?? "")}`}
              </dd>
              <dt>Date of birth</dt>
              <dd>{dobLabel(dob, todayDublin())}</dd>
              <dt>Price</dt>
              <dd>
                {medicalCard
                  ? `${coverLabel(String(patient.coverType))}: fee confirmed by the clinic (not charged online)`
                  : isFromPrice(service.priceLabel)
                    ? `${service.priceLabel}, final fee confirmed at the clinic`
                    : service.priceLabel}
              </dd>
            </dl>
          </div>
          <div
            className="alert red"
            style={{ marginTop: 14 }}
            dangerouslySetInnerHTML={{ __html: p.emergencyHtml }}
          />
          <h3 style={{ margin: "16px 0 8px" }}>Payment</h3>
          <div role="radiogroup" aria-label="Payment">
            {canOnline ? (
              <button
                type="button"
                role="radio"
                aria-checked={payChoice === "ONLINE"}
                className={`opt${payChoice === "ONLINE" ? " sel" : ""}`}
                onClick={() => setPayChoice("ONLINE")}
              >
                <span>
                  <b>Pay online now</b>
                  <br />
                  <span className="mut small">Card · Apple Pay · Google Pay (secured by Stripe)</span>
                </span>
                <span className="price">{service.priceLabel}</span>
              </button>
            ) : null}
            {canClinic ? (
              <button
                type="button"
                role="radio"
                aria-checked={payChoice === "CLINIC"}
                className={`opt${payChoice === "CLINIC" ? " sel" : ""}`}
                onClick={() => setPayChoice("CLINIC")}
              >
                <span>
                  <b>{medicalCard ? "Medical card / GP visit card" : "Pay at the clinic"}</b>
                  <br />
                  <span className="mut small">
                    {medicalCard
                      ? "Nothing is charged online. The clinic confirms the fee."
                      : "Pay at reception when you arrive"}
                  </span>
                </span>
              </button>
            ) : null}
          </div>
          {p.mocked && payChoice === "ONLINE" ? (
            <p className="testbar">TEST MODE: no real payment will be taken.</p>
          ) : null}
          <fieldset style={{ marginTop: 14 }}>
            <legend>Please confirm</legend>
            {(
              [
                [
                  "emergency",
                  <>
                    I understand this booking service is <b>not for emergencies</b>. If I have severe chest
                    pain, difficulty breathing, stroke symptoms or heavy bleeding I will call 112 or 999
                  </>,
                ],
                [
                  "privacy",
                  <>
                    I have read the{" "}
                    <Link href="/privacy" target="_blank" rel="noopener">
                      privacy notice
                    </Link>
                  </>,
                ],
                [
                  "terms",
                  <>
                    I accept the{" "}
                    <Link href="/terms" target="_blank" rel="noopener">
                      booking terms
                    </Link>{" "}
                    and{" "}
                    <Link href="/cancellation-policy" target="_blank" rel="noopener">
                      cancellation policy
                    </Link>
                    : {p.cancellationText}
                  </>,
                ],
                [
                  "comms",
                  <>I agree to receive emails about this appointment (confirmation, reminders and changes)</>,
                ],
                [
                  "health",
                  <>
                    I understand my health answers are used by the clinical team to prepare for and provide my
                    care, and are never sent by email
                  </>,
                ],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <label className="chk">
                  <input
                    type="checkbox"
                    id={`c-${k}`}
                    checked={consents[k]}
                    aria-invalid={!!cErrors[k]}
                    aria-describedby={cErrors[k] ? `c-${k}-e` : undefined}
                    onChange={(e) => setConsents((c) => ({ ...c, [k]: e.target.checked }))}
                  />
                  <span>
                    {label} <span aria-hidden="true">*</span>
                  </span>
                </label>
                {cErrors[k] ? (
                  <span className="ferr" id={`c-${k}-e`}>
                    {cErrors[k]}
                  </span>
                ) : null}
              </div>
            ))}
          </fieldset>
          <div
            className="card"
            style={{ background: "#f7f8fb", boxShadow: "none", padding: "8px 16px", marginTop: 6 }}
          >
            <label className="chk">
              <input
                type="checkbox"
                checked={consents.marketing}
                onChange={(e) => setConsents((c) => ({ ...c, marketing: e.target.checked }))}
              />
              <span>Optional: send me occasional clinic news by email. You can unsubscribe at any time.</span>
            </label>
          </div>
          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="btn ghost" onClick={() => setStep(4)}>
              Back
            </button>
            <button type="button" className="btn" disabled={busy} onClick={confirm}>
              {busy
                ? "Please wait…"
                : payChoice === "ONLINE"
                  ? "Continue to secure payment"
                  : "Confirm booking"}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** Countdown from the server's expiresAt. Rendered only after mount (no hydration mismatch). */
function HoldTimer({
  hold,
  onExpire,
  onExtended,
  onChangeTime,
}: {
  hold: HoldView;
  onExpire: () => void;
  onExtended: (iso: string) => void;
  onChangeTime: () => void;
}) {
  const [left, setLeft] = useState<number | null>(null);
  const [extended, setExtended] = useState(false);
  useEffect(() => {
    const tick = () => Math.max(0, Math.floor((Date.parse(hold.expiresAt) - Date.now()) / 1000));
    setLeft(tick());
    const t = setInterval(() => {
      const s = tick();
      setLeft(s);
      if (s === 0) {
        clearInterval(t);
        onExpire();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [hold.expiresAt, onExpire]);
  const mm = left === null ? "" : Math.floor(left / 60);
  const ss = left === null ? "" : String(left % 60).padStart(2, "0");
  return (
    <div className="hold row" style={{ justifyContent: "space-between" }}>
      <span>
        We are holding <b>{fmtWhen(hold.startsAt)}</b> for you
        {left !== null ? (
          <>
            {" "}
            for{" "}
            <b aria-hidden="true">
              {mm}:{ss}
            </b>
            <span className="sr-only" aria-live="polite">
              {left % 60 === 0 ? `${mm} minutes left` : ""}
            </span>
          </>
        ) : null}
        .
        {left !== null && left <= 180 && left > 0 ? (
          <span role="alert" style={{ display: "block", fontWeight: 700, marginTop: 4 }}>
            Less than 3 minutes left to finish your booking.
            {!extended ? " Need more time? Use “I need more time”." : ""}
          </span>
        ) : null}
      </span>
      <span className="row" style={{ gap: 6 }}>
        {left !== null && left < 300 && !extended ? (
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
        ) : null}
        <button type="button" className="btn ghost sm" onClick={onChangeTime}>
          Change time
        </button>
      </span>
    </div>
  );
}
