import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  ageBand,
  evalShowIf,
  redFlagMatches,
  validateAnswers,
  visibleKeys,
} from "@/lib/questionnaire/evaluate";
import {
  DraftFileSchema,
  draftToContent,
  VersionContentSchema,
  type SectionDef,
} from "@/lib/schemas/questionnaire";

const sections: SectionDef[] = [
  {
    title: "S",
    description: "",
    questions: [
      { key: "allergy", type: "YESNO", label: "Allergies?", required: true, accept: [], multiple: false },
      {
        key: "reaction",
        type: "TEXTAREA",
        label: "Reaction",
        required: true,
        showIf: { questionId: "allergy", equals: "yes" },
        accept: [],
        multiple: false,
      },
      {
        key: "detail",
        type: "TEXT",
        label: "Detail",
        required: true,
        showIf: { questionId: "reaction", in: ["rash"] },
        accept: [],
        multiple: false,
      },
      {
        key: "conds",
        type: "MULTI",
        label: "Conditions",
        required: false,
        options: [
          { value: "asthma", label: "Asthma" },
          { value: "diabetes", label: "Diabetes" },
          { value: "none", label: "None", exclusive: true },
        ],
        redFlag: { when: { in: ["asthma"] }, severity: "urgent", message: "Bring your inhaler" },
        accept: [],
        multiple: false,
      },
      {
        key: "pain",
        type: "SCALE",
        label: "Pain",
        required: false,
        minValue: 0,
        maxValue: 10,
        redFlag: { when: { gte: 9 }, severity: "emergency", message: "Call 112" },
        accept: [],
        multiple: false,
      },
      {
        key: "preg",
        type: "SINGLE",
        label: "Pregnant?",
        required: false,
        options: [
          { value: "no", label: "No" },
          { value: "yes", label: "Yes" },
        ],
        showIf: { questionId: "patient.sexAtBirth", equals: "FEMALE" },
        accept: [],
        multiple: false,
      },
    ],
  },
];

describe("showIf", () => {
  it("equals / in / all and patient context", () => {
    expect(evalShowIf({ questionId: "a", equals: "yes" }, { a: "yes" }, {})).toBe(true);
    expect(evalShowIf({ questionId: "a", in: ["x", "y"] }, { a: ["z", "y"] }, {})).toBe(true);
    expect(
      evalShowIf(
        {
          all: [
            { questionId: "a", equals: "1" },
            { questionId: "patient.sexAtBirth", equals: "MALE" },
          ],
        },
        { a: "1" },
        { sexAtBirth: "FEMALE" },
      ),
    ).toBe(false);
  });
  it("cascades: hidden parent hides dependants even if answers remain", () => {
    const v = visibleKeys(sections, { allergy: "no", reaction: "rash" }, {});
    expect(v.has("reaction")).toBe(false);
    expect(v.has("detail")).toBe(false);
    expect(v.has("preg")).toBe(false);
    expect(visibleKeys(sections, {}, { sexAtBirth: "FEMALE" }).has("preg")).toBe(true);
  });
});

describe("validateAnswers", () => {
  it("requires visible required answers only and strips hidden ones", () => {
    const r = validateAnswers(sections, { allergy: "no", reaction: "should be stripped" }, {});
    expect(r.ok).toBe(true);
    expect(r.clean).toEqual({ allergy: "no" });
    const r2 = validateAnswers(sections, { allergy: "yes" }, {});
    expect(r2.ok).toBe(false);
    expect(r2.errors.reaction).toBeTruthy();
  });
  it("rejects bad types, options and exclusive combinations", () => {
    expect(validateAnswers(sections, { allergy: "maybe" }, {}).errors.allergy).toBeTruthy();
    expect(
      validateAnswers(sections, { allergy: "no", conds: ["none", "asthma"] }, {}).errors.conds,
    ).toBeTruthy();
    expect(validateAnswers(sections, { allergy: "no", conds: ["cancer"] }, {}).errors.conds).toBeTruthy();
    expect(validateAnswers(sections, { allergy: "no", pain: 11 }, {}).errors.pain).toBeTruthy();
  });
  it("reports red flags without blocking", () => {
    const r = validateAnswers(sections, { allergy: "no", conds: ["asthma"], pain: 9 }, {});
    expect(r.ok).toBe(true);
    expect(r.flags.map((f) => f.severity).sort()).toEqual(["emergency", "urgent"]);
    expect(redFlagMatches({ when: { gte: 9 }, severity: "emergency", message: "" }, 8)).toBe(false);
  });
});

describe("draft questionnaire file", () => {
  it("imports all 17 questionnaires and every one passes the builder's structural rules", () => {
    const draft = DraftFileSchema.parse(
      JSON.parse(readFileSync("prisma/seed/data/questionnaires-draft.json", "utf8")),
    );
    expect(draft.questionnaires).toHaveLength(17);
    for (const q of draft.questionnaires)
      expect(VersionContentSchema.safeParse(draftToContent(q)).success).toBe(true);
  });
  it("rejects showIf pointing at a later question and duplicate ids", () => {
    const bad = VersionContentSchema.safeParse({
      sections: [
        {
          title: "x",
          questions: [
            { key: "a", type: "TEXT", label: "A", showIf: { questionId: "b", equals: "1" } },
            { key: "b", type: "TEXT", label: "B" },
            { key: "b", type: "TEXT", label: "B2" },
          ],
        },
      ],
    });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues.length).toBe(2);
  });
});

describe("builder validation (D-29)", () => {
  it("rejects duplicate option values", () => {
    const r = VersionContentSchema.safeParse({
      sections: [
        {
          title: "x",
          questions: [
            {
              key: "a",
              type: "SINGLE",
              label: "A",
              options: [
                { value: "x", label: "X" },
                { value: "x", label: "X again" },
              ],
            },
          ],
        },
      ],
    });
    expect(r.success).toBe(false);
  });
});

describe("age rules in the general questionnaire (persona 2, pending clinical approval)", () => {
  const draft = DraftFileSchema.parse(
    JSON.parse(readFileSync("prisma/seed/data/questionnaires-draft.json", "utf8")),
  );
  const general = draftToContent(draft.questionnaires.find((q) => q.key === "general")!);
  const vis = (age: number, sex: string) =>
    visibleKeys(general.sections, {}, { ageYears: age, ageBand: ageBand(age), sexAtBirth: sex });
  it("hides lifestyle, occupation and pregnancy questions for a young child", () => {
    const v = vis(6, "FEMALE");
    for (const k of ["g_smoking", "g_audit1", "g_drugs", "g_occupation", "g_pregnancy"])
      expect(v.has(k)).toBe(false);
  });
  it("shows them for adults; pregnancy only for female or intersex", () => {
    const f = vis(30, "FEMALE");
    for (const k of ["g_smoking", "g_audit1", "g_drugs", "g_occupation", "g_pregnancy"])
      expect(f.has(k)).toBe(true);
    expect(vis(30, "MALE").has("g_pregnancy")).toBe(false);
    expect(vis(14, "MALE").has("g_occupation")).toBe(false);
    expect(vis(14, "MALE").has("g_smoking")).toBe(true);
  });
  it("bands", () => {
    expect([ageBand(11), ageBand(12), ageBand(16), ageBand(18), ageBand(undefined)]).toEqual([
      "child",
      "young-teen",
      "older-teen",
      "adult",
      undefined,
    ]);
  });
});
