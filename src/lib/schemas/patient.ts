/** Patient registration schema (patient-requirements.md §1), shared by client and server. */
import { z } from "zod";
import { eircodeProblem, normaliseEircode, normalisePhone } from "@/lib/format";
import { ageOn, isDateStr } from "@/lib/time";

export const SEX_AT_BIRTH = ["FEMALE", "MALE", "INTERSEX"] as const;
export const COVER_TYPES = ["NONE", "MEDICAL_CARD", "GP_VISIT_CARD", "PRIVATE_INSURANCE"] as const;
export const GUARDIAN_AGE = 18;

const name = z.string().trim().min(1, "Required").max(80);
const optText = (max = 120) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const phoneField = z
  .string()
  .trim()
  .min(1, "Required")
  .transform((v, ctx) => {
    const p = normalisePhone(v);
    if (!p) {
      ctx.addIssue({ code: "custom", message: "Enter a valid phone number, e.g. 086 123 4567" });
      return z.NEVER;
    }
    return p;
  });

const optPhone = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    const p = normalisePhone(v);
    if (!p) {
      ctx.addIssue({ code: "custom", message: "Enter a valid phone number" });
      return z.NEVER;
    }
    return p;
  });

export const dobField = z
  .string()
  .refine(isDateStr, "Enter a valid date of birth")
  .refine(
    (d) => d >= "1900-01-01" && d <= new Date().toISOString().slice(0, 10),
    "Enter a valid date of birth",
  );

export const PatientBaseSchema = z.object({
  firstName: name,
  lastName: name,
  preferredName: optText(80),
  dateOfBirth: dobField,
  sexAtBirth: z.enum(SEX_AT_BIRTH, { message: "Please choose" }),
  mobile: phoneField,
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  addressLine1: z.string().trim().min(1, "Required").max(120),
  addressLine2: optText(120),
  town: z.string().trim().min(1, "Required").max(80),
  county: optText(60),
  eircode: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const e = normaliseEircode(v);
      if (!e) {
        ctx.addIssue({ code: "custom", message: eircodeProblem(v) ?? "Enter a valid Eircode" });
        return z.NEVER;
      }
      return e;
    }),
  emergencyContactName: optText(80),
  emergencyContactPhone: optPhone,
  gpName: optText(80),
  gpPractice: optText(120),
  coverType: z.enum(COVER_TYPES).default("NONE"),
  coverDetails: optText(200),
  guardianName: optText(80),
  guardianRelationship: optText(40),
  guardianPhone: optPhone,
  guardianEmail: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.string().email("Enter a valid email").optional()),
  preferredLanguage: optText(60),
  interpreterRequired: z.boolean().default(false),
});

/** Guardian block becomes required when the patient is under 18. */
export const PatientInputSchema = PatientBaseSchema.superRefine((p, ctx) => {
  const today = new Date().toISOString().slice(0, 10);
  if (ageOn(p.dateOfBirth, today) < GUARDIAN_AGE) {
    if (!p.guardianName)
      ctx.addIssue({ code: "custom", path: ["guardianName"], message: "Required for patients under 18" });
    if (!p.guardianRelationship)
      ctx.addIssue({
        code: "custom",
        path: ["guardianRelationship"],
        message: "Required for patients under 18",
      });
    if (!p.guardianPhone)
      ctx.addIssue({ code: "custom", path: ["guardianPhone"], message: "Required for patients under 18" });
  }
});
export type PatientInput = z.output<typeof PatientInputSchema>;
export type PatientFormValues = z.input<typeof PatientInputSchema>;

/** Staff quick-register: only name + one contact route required; the rest completed at reception. */
export const StaffPatientSchema = z.object({
  firstName: name,
  lastName: name,
  dateOfBirth: dobField,
  sexAtBirth: z.enum(SEX_AT_BIRTH),
  mobile: phoneField,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .max(200)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});
export type StaffPatientInput = z.output<typeof StaffPatientSchema>;

/** Map zod issues to {field: message} for forms. */
/**
 * Map zod issues to {field: message} for forms (D-31). Our own messages are kept; zod's
 * technical defaults ("Invalid input: expected string…") are replaced with plain English.
 */
export function friendlyMessage(issue: z.core.$ZodIssue): string {
  const m = issue.message;
  if (
    !/^(Invalid|Expected|Too (small|big)|String must|Required$)/i.test(m) &&
    !/expected .* received/i.test(m)
  )
    return m;
  if (issue.code === "invalid_value") return "Please choose an option.";
  if (issue.code === "too_small") return "Please fill in this field.";
  if (issue.code === "too_big") return "This is too long. Please shorten it.";
  if (issue.code === "invalid_format") return "Please check the format of this field.";
  return "Please fill in this field.";
}

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = i.path.join(".");
    if (k && !out[k]) out[k] = friendlyMessage(i);
  }
  return out;
}
