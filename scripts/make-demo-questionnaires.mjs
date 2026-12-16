// CLIENT DEMO BRANCH ONLY: builds prisma/seed/data/questionnaires-demo.json from the real
// draft questionnaires, keeping about six questions per booking so the client walk-through
// stays short. The wording is the clinic's own draft, unchanged: questions are only dropped.
//   general questionnaire: emergency check, reason, medicines, allergies, file upload (5)
//   each service questionnaire: its first always-shown question (1)
// Follow-up questions (showIf) are kept only when the question they depend on is kept.
// Run: node scripts/make-demo-questionnaires.mjs
import { readFileSync, writeFileSync } from "node:fs";

const SRC = "prisma/seed/data/questionnaires-draft.json";
const OUT = "prisma/seed/data/questionnaires-demo.json";
const GENERAL_KEEP = ["g_emergency_check", "g_reason", "g_meds", "g_allergies", "g_uploads"];
const SERVICE_KEEP = 1;

/** Question ids a showIf condition depends on (patient.* fields are not questions). */
function refs(cond) {
  if (!cond || typeof cond !== "object") return [];
  if (Array.isArray(cond.all)) return cond.all.flatMap(refs);
  if (Array.isArray(cond.any)) return cond.any.flatMap(refs);
  return cond.questionId && !String(cond.questionId).startsWith("patient.") ? [cond.questionId] : [];
}

const draft = JSON.parse(readFileSync(SRC, "utf8"));
for (const q of draft.questionnaires) {
  const all = q.sections.flatMap((s) => s.questions);
  const keep = new Set(
    q.general
      ? GENERAL_KEEP
      : all
          .filter((x) => !x.showIf)
          .slice(0, SERVICE_KEEP)
          .map((x) => x.id),
  );
  // Follow-ups of kept questions (to any depth).
  let grew = true;
  while (grew) {
    grew = false;
    for (const x of all)
      if (
        !keep.has(x.id) &&
        x.showIf &&
        refs(x.showIf).length &&
        refs(x.showIf).every((id) => keep.has(id))
      ) {
        keep.add(x.id);
        grew = true;
      }
  }
  q.sections = q.sections
    .map((s) => ({ ...s, questions: s.questions.filter((x) => keep.has(x.id)) }))
    .filter((s) => s.questions.length > 0);
  console.log(
    q.key.padEnd(22),
    `${q.sections.flatMap((s) => s.questions).filter((x) => !x.showIf).length} shown`,
    `+ ${q.sections.flatMap((s) => s.questions).filter((x) => x.showIf).length} follow-ups`,
  );
}
writeFileSync(OUT, JSON.stringify(draft, null, 2) + "\n");
console.log("wrote", OUT);
