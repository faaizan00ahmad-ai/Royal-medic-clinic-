/**
 * Questionnaire definition schema, shared by the seed importer, the admin builder,
 * the patient renderer and server-side validation. Mirrors docs/questionnaires-draft.json.
 */
import { z } from "zod";

export const QUESTION_TYPES = [
  "TEXT",
  "TEXTAREA",
  "YESNO",
  "SINGLE",
  "MULTI",
  "SCALE",
  "DATE",
  "FILE",
] as const;
export type QuestionTypeT = (typeof QUESTION_TYPES)[number];

export const OptionSchema = z.object({
  value: z.string().min(1).max(80),
  label: z.string().min(1).max(300),
  exclusive: z.boolean().optional(),
});
export type QOption = z.infer<typeof OptionSchema>;

export type ShowIf =
  { questionId: string; equals: string } | { questionId: string; in: string[] } | { all: ShowIf[] };

export const ShowIfSchema: z.ZodType<ShowIf> = z.lazy(() =>
  z.union([
    z.object({ questionId: z.string().min(1), equals: z.string() }),
    z.object({ questionId: z.string().min(1), in: z.array(z.string()).min(1) }),
    z.object({ all: z.array(ShowIfSchema).min(1) }),
  ]),
);

export const RedFlagSchema = z.object({
  when: z
    .object({ equals: z.string().optional(), in: z.array(z.string()).optional(), gte: z.number().optional() })
    .refine((w) => w.equals !== undefined || w.in !== undefined || w.gte !== undefined, "Empty condition"),
  severity: z.enum(["emergency", "urgent"]),
  message: z.string().min(1).max(600),
});
export type RedFlag = z.infer<typeof RedFlagSchema>;

export const QuestionSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_]+$/, "Use lower-case letters, digits and underscores"),
  type: z.enum(QUESTION_TYPES),
  label: z.string().min(1).max(500),
  helpText: z.string().max(600).nullish(),
  required: z.boolean().default(false),
  options: z.array(OptionSchema).nullish(),
  showIf: ShowIfSchema.nullish(),
  redFlag: RedFlagSchema.nullish(),
  minValue: z.number().int().nullish(),
  maxValue: z.number().int().nullish(),
  accept: z.array(z.string()).default([]),
  multiple: z.boolean().default(false),
  maxSizeMb: z.number().int().min(1).max(10).nullish(),
});
export type QuestionDef = z.infer<typeof QuestionSchema>;

export const SectionSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(600).default(""),
  questions: z.array(QuestionSchema),
});
export type SectionDef = z.infer<typeof SectionSchema>;

function showIfRefs(s: ShowIf): string[] {
  if ("all" in s) return s.all.flatMap(showIfRefs);
  return [s.questionId];
}

/** Whole questionnaire version content, with structural rules enforced on publish/import. */
export const VersionContentSchema = z
  .object({ sections: z.array(SectionSchema).min(1) })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.sections.forEach((sec, si) =>
      sec.questions.forEach((q, qi) => {
        const path = ["sections", si, "questions", qi];
        if (seen.has(q.key))
          ctx.addIssue({ code: "custom", path, message: `Duplicate question id "${q.key}"` });
        const values = (q.options ?? []).map((o) => o.value);
        if (new Set(values).size !== values.length)
          ctx.addIssue({ code: "custom", path, message: `"${q.key}" has two options with the same value` });
        if ((q.type === "SINGLE" || q.type === "MULTI") && (q.options?.length ?? 0) < 2)
          ctx.addIssue({ code: "custom", path, message: `"${q.key}" needs at least 2 options` });
        if (q.showIf)
          for (const ref of showIfRefs(q.showIf))
            if (!ref.startsWith("patient.") && !seen.has(ref))
              ctx.addIssue({
                code: "custom",
                path,
                message: `"${q.key}" shows only after an earlier question; "${ref}" is not earlier`,
              });
        seen.add(q.key);
      }),
    );
  });
export type VersionContent = z.infer<typeof VersionContentSchema>;

/** Draft JSON file format (docs/questionnaires-draft.json). */
const DraftQuestion = z.object({
  id: z.string(),
  label: z.string(),
  type: z.enum(["text", "textarea", "yesno", "single", "multi", "scale", "date", "file"]),
  required: z.boolean().default(false),
  help: z.string().optional(),
  options: z.array(OptionSchema).optional(),
  showIf: ShowIfSchema.optional(),
  redFlag: RedFlagSchema.optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  accept: z.array(z.string()).optional(),
  multiple: z.boolean().optional(),
  maxSizeMb: z.number().optional(),
});
export const DraftFileSchema = z.object({
  meta: z.object({ status: z.string() }).passthrough(),
  questionnaires: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      serviceKeys: z.array(z.string()),
      general: z.boolean().optional(),
      version: z.number().int(),
      sections: z.array(z.object({ title: z.string(), questions: z.array(DraftQuestion) })),
    }),
  ),
});
export type DraftFile = z.infer<typeof DraftFileSchema>;

/** Convert one draft questionnaire into the builder's content shape. */
export function draftToContent(q: DraftFile["questionnaires"][number]): VersionContent {
  return VersionContentSchema.parse({
    sections: q.sections.map((s) => ({
      title: s.title,
      description: "",
      questions: s.questions.map((d) => ({
        key: d.id,
        type: d.type.toUpperCase(),
        label: d.label,
        helpText: d.help ?? null,
        required: d.required,
        options: d.options
          ? d.options.map((o) => (d.type === "multi" && o.value === "none" ? { ...o, exclusive: true } : o))
          : null,
        showIf: d.showIf ?? null,
        redFlag: d.redFlag ?? null,
        minValue: d.min ?? null,
        maxValue: d.max ?? null,
        accept: d.accept ?? [],
        multiple: d.multiple ?? false,
        maxSizeMb: d.maxSizeMb ? Math.min(10, d.maxSizeMb) : null,
      })),
    })),
  });
}

/** Answer values: strings, string arrays (MULTI, FILE upload ids) or numbers (SCALE). */
export const AnswerValueSchema = z.union([
  z.string().max(5000),
  z.array(z.string().max(300)).max(50),
  z.number(),
]);
export type AnswerValue = z.infer<typeof AnswerValueSchema>;
export const AnswersSchema = z.record(z.string().max(64), AnswerValueSchema);
export type Answers = z.infer<typeof AnswersSchema>;
