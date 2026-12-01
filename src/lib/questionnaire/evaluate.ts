/**
 * Questionnaire evaluation shared by the client renderer and server validation
 * (architecture.md §5.8). Not triage: red flags only produce a safety message.
 */
import type {
  AnswerValue,
  Answers,
  QuestionDef,
  RedFlag,
  SectionDef,
  ShowIf,
} from "@/lib/schemas/questionnaire";

/** Registration context available to showIf as "patient.<field>". */
export type PatientContext = Record<string, string | number | undefined>;

/**
 * Age band for questionnaire rules (persona 2): "patient.ageBand" in showIf. Bands, pending
 * Dr Khalid's approval: child (under 12), young-teen (12-15), older-teen (16-17), adult (18+).
 */
export function ageBand(ageYears: number | undefined): string | undefined {
  if (ageYears === undefined || !Number.isFinite(ageYears)) return undefined;
  if (ageYears < 12) return "child";
  if (ageYears < 16) return "young-teen";
  if (ageYears < 18) return "older-teen";
  return "adult";
}

function valueOf(id: string, answers: Answers, ctx: PatientContext): AnswerValue | undefined {
  if (id.startsWith("patient.")) {
    const v = ctx[id.slice("patient.".length)];
    return v === undefined ? undefined : typeof v === "number" ? v : String(v);
  }
  return answers[id];
}

function isEmpty(v: AnswerValue | undefined): boolean {
  if (v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function matchesEquals(v: AnswerValue | undefined, target: string): boolean {
  if (v === undefined) return false;
  if (Array.isArray(v)) return v.includes(target);
  return String(v) === target;
}

function matchesIn(v: AnswerValue | undefined, list: string[]): boolean {
  if (v === undefined) return false;
  if (Array.isArray(v)) return v.some((x) => list.includes(x));
  return list.includes(String(v));
}

export function evalShowIf(rule: ShowIf | null | undefined, answers: Answers, ctx: PatientContext): boolean {
  if (!rule) return true;
  if ("all" in rule) return rule.all.every((r) => evalShowIf(r, answers, ctx));
  const v = valueOf(rule.questionId, answers, ctx);
  if ("equals" in rule) return matchesEquals(v, rule.equals);
  return matchesIn(v, rule.in);
}

export function redFlagMatches(flag: RedFlag | null | undefined, v: AnswerValue | undefined): boolean {
  if (!flag || isEmpty(v)) return false;
  const w = flag.when;
  if (w.equals !== undefined && matchesEquals(v, w.equals)) return true;
  if (w.in !== undefined && matchesIn(v, w.in)) return true;
  if (w.gte !== undefined && typeof v === "number" && v >= w.gte) return true;
  return false;
}

/**
 * Keys visible given the current answers, evaluated in order so a question hidden
 * upstream also hides anything that depends on it.
 */
export function visibleKeys(sections: SectionDef[], answers: Answers, ctx: PatientContext): Set<string> {
  const visible = new Set<string>();
  const effective: Answers = {};
  for (const s of sections)
    for (const q of s.questions) {
      if (evalShowIf(q.showIf, effective, ctx)) {
        visible.add(q.key);
        const v = answers[q.key];
        if (v !== undefined) effective[q.key] = v;
      }
    }
  return visible;
}

export interface FlagHit {
  key: string;
  severity: "emergency" | "urgent";
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  clean: Answers;
  errors: Record<string, string>;
  flags: FlagHit[];
}

function checkType(q: QuestionDef, v: AnswerValue): string | null {
  const opts = q.options?.map((o) => o.value) ?? [];
  switch (q.type) {
    case "TEXT":
      return typeof v === "string" && v.length <= 500 ? null : "Please keep this under 500 characters.";
    case "TEXTAREA":
      return typeof v === "string" && v.length <= 2000 ? null : "Please keep this under 2,000 characters.";
    case "DATE":
      return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? null : "Please enter a valid date.";
    case "YESNO":
      return v === "yes" || v === "no" ? null : "Please choose yes or no.";
    case "SINGLE":
      return typeof v === "string" && opts.includes(v) ? null : "Please choose one of the options.";
    case "MULTI": {
      if (!Array.isArray(v) || !v.every((x) => opts.includes(x))) return "Please choose from the options.";
      const exclusive = q.options?.filter((o) => o.exclusive).map((o) => o.value) ?? [];
      if (v.length > 1 && v.some((x) => exclusive.includes(x)))
        return "“None” cannot be combined with other answers.";
      return null;
    }
    case "SCALE": {
      const min = q.minValue ?? 0;
      const max = q.maxValue ?? 10;
      return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max
        ? null
        : `Choose a number from ${min} to ${max}.`;
    }
    case "FILE":
      return Array.isArray(v) && v.length <= 5 ? null : "Too many files.";
  }
}

/** Server-authoritative validation: required, types, options, showIf; hidden answers stripped. */
export function validateAnswers(
  sections: SectionDef[],
  answers: Answers,
  ctx: PatientContext,
): ValidationResult {
  const visible = visibleKeys(sections, answers, ctx);
  const clean: Answers = {};
  const errors: Record<string, string> = {};
  const flags: FlagHit[] = [];
  for (const s of sections)
    for (const q of s.questions) {
      if (!visible.has(q.key)) continue;
      const v = answers[q.key];
      if (isEmpty(v)) {
        if (q.required && q.type !== "FILE") errors[q.key] = "This question needs an answer.";
        continue;
      }
      const err = checkType(q, v as AnswerValue);
      if (err) {
        errors[q.key] = err;
        continue;
      }
      clean[q.key] = v as AnswerValue;
      if (redFlagMatches(q.redFlag, v))
        flags.push({ key: q.key, severity: q.redFlag!.severity, message: q.redFlag!.message });
    }
  return { ok: Object.keys(errors).length === 0, clean, errors, flags };
}

/** Human-readable answer for the clinician view and exports. */
export function answerLabel(q: Pick<QuestionDef, "type" | "options">, v: AnswerValue): string {
  const label = (x: string) => q.options?.find((o) => o.value === x)?.label ?? x;
  if (q.type === "YESNO") return v === "yes" ? "Yes" : v === "no" ? "No" : String(v);
  if (Array.isArray(v)) return q.type === "FILE" ? `${v.length} file(s)` : v.map(label).join("; ");
  if (q.type === "SINGLE") return label(String(v));
  return String(v);
}

export function highestSeverity(flags: FlagHit[]): "emergency" | "urgent" | null {
  if (flags.some((f) => f.severity === "emergency")) return "emergency";
  return flags.length ? "urgent" : null;
}
