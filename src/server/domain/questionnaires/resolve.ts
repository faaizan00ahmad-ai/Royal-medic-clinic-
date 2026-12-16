import "server-only";
import { db, type Tx } from "@/server/infra/db";
import { flag } from "@/server/infra/env";
import { isDemo } from "@/server/infra/demo";
import { getSetting } from "@/server/infra/settings";
import { VersionContentSchema, type SectionDef } from "@/lib/schemas/questionnaire";

export interface ResolvedQuestionnaire {
  versionId: string;
  key: string;
  title: string;
  version: number;
  approved: boolean;
  sections: SectionDef[];
}

/** Unapproved (seeded draft wording) versions are shown only with the dev flag. */
export function showUnapproved(): boolean {
  // CLIENT DEMO: the seeded draft wording is shown (the demo banner says nothing is real).
  return flag(process.env.DEV_SHOW_UNAPPROVED_QUESTIONNAIRES) || isDemo();
}

/**
 * Questionnaires for a service (architecture.md §5.8): the general one (if the service
 * requires it) followed by the service-specific ones, each at its latest PUBLISHED version.
 */
export async function resolveForService(
  serviceId: string,
  client: Tx | typeof db = db,
): Promise<ResolvedQuestionnaire[]> {
  const service = await client.service.findUnique({
    where: { id: serviceId },
    select: {
      requiresGeneralQuestionnaire: true,
      questionnaires: { orderBy: { sort: "asc" }, select: { questionnaireId: true } },
    },
  });
  if (!service) return [];
  const ids = service.questionnaires.map((q) => q.questionnaireId);
  const qs = await client.questionnaire.findMany({
    where: {
      active: true,
      OR: [...(service.requiresGeneralQuestionnaire ? [{ isGeneral: true }] : []), { id: { in: ids } }],
    },
    include: {
      versions: {
        where: {
          status: "PUBLISHED",
          locale: "en",
          ...(showUnapproved() ? {} : { clinicalApprovedAt: { not: null } }),
        },
        orderBy: { version: "desc" },
        take: 1,
      },
    },
  });
  qs.sort(
    (a, b) =>
      Number(b.isGeneral) - Number(a.isGeneral) || ids.indexOf(a.id) - ids.indexOf(b.id) || a.sort - b.sort,
  );
  // D-02: per-questionnaire switch for answer-driven safety messages (default on).
  const off = new Set((await getSetting("clinical", client)).redFlagMessagesOff);
  const out: ResolvedQuestionnaire[] = [];
  for (const q of qs) {
    const v = q.versions[0];
    if (!v) continue;
    const parsed = VersionContentSchema.safeParse(v.snapshot);
    if (!parsed.success) continue;
    const sections = off.has(q.key)
      ? parsed.data.sections.map((s) => ({
          ...s,
          questions: s.questions.map((x) => ({ ...x, redFlag: null })),
        }))
      : parsed.data.sections;
    out.push({
      versionId: v.id,
      key: q.key,
      title: q.title,
      version: v.version,
      approved: v.clinicalApprovedAt !== null,
      sections,
    });
  }
  return out;
}
