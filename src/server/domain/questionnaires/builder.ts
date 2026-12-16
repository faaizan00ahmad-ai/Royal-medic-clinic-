import "server-only";
/**
 * Questionnaire builder (architecture.md §5.8): drafts are edited, published versions are
 * immutable. Publishing requires a doctor/owner's clinical approval of the wording.
 */
import { db, Prisma, type Tx } from "@/server/infra/db";
import { VersionContentSchema, type VersionContent } from "@/lib/schemas/questionnaire";
import { slugify } from "@/lib/format";
import { getSetting, setSetting } from "@/server/infra/settings";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan, can } from "../staff/permissions";

function assertBuilder(actor: Actor) {
  if (
    actor.type !== "USER" ||
    !(can(actor.user, "questionnaires.manage") || can(actor.user, "questionnaires.approve"))
  )
    throw new DomainError("FORBIDDEN");
  return actor.user;
}

export async function listQuestionnaires(actor: Actor) {
  assertBuilder(actor);
  return db.questionnaire.findMany({
    orderBy: [{ isGeneral: "desc" }, { sort: "asc" }],
    include: {
      versions: {
        orderBy: { version: "desc" },
        select: { id: true, version: true, status: true, clinicalApprovedAt: true, publishedAt: true },
      },
      services: { include: { service: { select: { id: true, name: true, slug: true } } } },
    },
  });
}

async function writeContent(tx: Tx, versionId: string, content: VersionContent) {
  await tx.questionnaireSection.deleteMany({ where: { versionId } });
  for (const [si, s] of content.sections.entries())
    await tx.questionnaireSection.create({
      data: {
        versionId,
        title: s.title,
        description: s.description,
        sort: si,
        questions: {
          create: s.questions.map((q, qi) => ({
            key: q.key,
            type: q.type,
            label: q.label,
            helpText: q.helpText ?? null,
            required: q.required,
            options: q.options ? (q.options as Prisma.InputJsonValue) : Prisma.DbNull,
            showIf: q.showIf ? (q.showIf as Prisma.InputJsonValue) : Prisma.DbNull,
            redFlag: q.redFlag ? (q.redFlag as Prisma.InputJsonValue) : Prisma.DbNull,
            minValue: q.minValue ?? null,
            maxValue: q.maxValue ?? null,
            accept: q.accept,
            multiple: q.multiple,
            maxSizeMb: q.maxSizeMb ?? null,
            sort: qi,
          })),
        },
      },
    });
  await tx.questionnaireVersion.update({ where: { id: versionId }, data: { snapshot: content } });
}

/** The editable draft, cloned from the latest version if none exists. */
/**
 * BUG-4.6: read-only view for the edit page. Returns the open draft, or the latest version's
 * content with versionId null (no draft is created until the first save).
 */
export async function getDraftView(
  actor: Actor,
  questionnaireId: string,
): Promise<{ versionId: string | null; version: number; content: VersionContent }> {
  assertBuilder(actor);
  const q = await db.questionnaire.findUnique({
    where: { id: questionnaireId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!q) throw new DomainError("NOT_FOUND");
  const latest = q.versions[0];
  const parsed = latest ? VersionContentSchema.safeParse(latest.snapshot) : null;
  const content: VersionContent = parsed?.success
    ? parsed.data
    : { sections: [{ title: "Questions", description: "", questions: [] }] };
  if (latest?.status === "DRAFT") return { versionId: latest.id, version: latest.version, content };
  return { versionId: null, version: (latest?.version ?? 0) + 1, content };
}

/** Save into the open draft, creating it on the first save (BUG-4.6). Returns the draft id. */
export async function saveDraftFor(
  actor: Actor,
  questionnaireId: string,
  versionId: string | null,
  content: unknown,
): Promise<string> {
  assertCan(actor, "questionnaires.manage");
  const id = versionId ?? (await getOrCreateDraft(actor, questionnaireId)).versionId;
  await saveDraft(actor, id, content);
  return id;
}

export async function getOrCreateDraft(
  actor: Actor,
  questionnaireId: string,
): Promise<{ versionId: string; version: number; content: VersionContent }> {
  assertBuilder(actor);
  const q = await db.questionnaire.findUnique({
    where: { id: questionnaireId },
    include: { versions: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!q) throw new DomainError("NOT_FOUND");
  const latest = q.versions[0];
  if (latest?.status === "DRAFT") {
    const parsed = VersionContentSchema.safeParse(latest.snapshot);
    return {
      versionId: latest.id,
      version: latest.version,
      content: parsed.success
        ? parsed.data
        : { sections: [{ title: "Questions", description: "", questions: [] }] },
    };
  }
  const base = latest ? VersionContentSchema.safeParse(latest.snapshot) : null;
  const content: VersionContent = base?.success
    ? base.data
    : { sections: [{ title: "Questions", description: "", questions: [] }] };
  const v = await db.$transaction(async (tx) => {
    const created = await tx.questionnaireVersion.create({
      data: { questionnaireId, version: (latest?.version ?? 0) + 1, status: "DRAFT", locale: "en" },
    });
    await writeContent(tx, created.id, content);
    return created;
  });
  return { versionId: v.id, version: v.version, content };
}

/** Save draft content (drafts may be incomplete; structure is still validated). */
export async function saveDraft(actor: Actor, versionId: string, content: unknown) {
  const user = assertCan(actor, "questionnaires.manage");
  const parsed = VersionContentSchema.safeParse(content);
  if (!parsed.success)
    throw new DomainError("VALIDATION", parsed.error.issues[0]?.message ?? "Check the questions");
  await db.$transaction(async (tx) => {
    const v = await tx.questionnaireVersion.findUnique({ where: { id: versionId } });
    if (!v || v.status !== "DRAFT")
      throw new DomainError("CONFLICT", "Published versions cannot be changed. Edit the draft instead.");
    await writeContent(tx, versionId, parsed.data);
    await audit(tx, actor, "questionnaire.draft_saved", {
      entityType: "QuestionnaireVersion",
      entityId: versionId,
      summary: `Draft questionnaire saved by ${user.name}`,
    });
  });
}

/** Publish a draft: freeze it, retire the previous published version. Needs clinical approval. */
export async function publishDraft(actor: Actor, versionId: string, approved: boolean) {
  const user = assertCan(actor, "questionnaires.approve");
  if (!approved)
    throw new DomainError("VALIDATION", "Tick “I have reviewed and approve this wording” to publish.");
  await db.$transaction(async (tx) => {
    const v = await tx.questionnaireVersion.findUnique({ where: { id: versionId } });
    if (!v || v.status !== "DRAFT") throw new DomainError("CONFLICT", "Only drafts can be published.");
    const content = VersionContentSchema.safeParse(v.snapshot);
    if (!content.success || !content.data.sections.some((s) => s.questions.length))
      throw new DomainError("VALIDATION", "Add at least one question before publishing.");
    await tx.questionnaireVersion.updateMany({
      where: { questionnaireId: v.questionnaireId, locale: v.locale, status: "PUBLISHED" },
      data: { status: "RETIRED" },
    });
    await tx.questionnaireVersion.update({
      where: { id: versionId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedById: user.id,
        clinicalApprovedAt: new Date(),
        clinicalApprovedById: user.id,
      },
    });
    await audit(tx, actor, "questionnaire.publish", {
      entityType: "QuestionnaireVersion",
      entityId: versionId,
      summary: `Published questionnaire version ${v.version} (wording approved by ${user.name})`,
    });
  });
}

/** Approve the wording of an already-published version (e.g. the seeded draft wording). */
export async function approvePublished(actor: Actor, versionId: string) {
  const user = assertCan(actor, "questionnaires.approve");
  await db.$transaction(async (tx) => {
    const v = await tx.questionnaireVersion.findUnique({ where: { id: versionId } });
    if (!v || v.status !== "PUBLISHED") throw new DomainError("CONFLICT");
    await tx.questionnaireVersion.update({
      where: { id: versionId },
      data: { clinicalApprovedAt: new Date(), clinicalApprovedById: user.id },
    });
    await audit(tx, actor, "questionnaire.approve", {
      entityType: "QuestionnaireVersion",
      entityId: versionId,
      summary: `Approved questionnaire wording (v${v.version})`,
    });
  });
}

export async function setQuestionnaireActive(actor: Actor, id: string, active: boolean) {
  assertCan(actor, "questionnaires.manage");
  await db.$transaction(async (tx) => {
    const q = await tx.questionnaire.update({ where: { id }, data: { active } });
    await audit(tx, actor, active ? "questionnaire.activate" : "questionnaire.deactivate", {
      entityType: "Questionnaire",
      entityId: id,
      summary: `${active ? "Activated" : "Deactivated"} ${q.title}`,
    });
  });
}

/** D-02: switch answer-driven safety (112/999) messages on or off for one questionnaire. */
export async function setRedFlagMessages(actor: Actor, id: string, on: boolean) {
  assertCan(actor, "questionnaires.manage");
  const q = await db.questionnaire.findUniqueOrThrow({ where: { id } });
  const clinical = await getSetting("clinical");
  const off = new Set(clinical.redFlagMessagesOff);
  if (on) off.delete(q.key);
  else off.add(q.key);
  await db.$transaction(async (tx) => {
    await setSetting(tx, "clinical", { ...clinical, redFlagMessagesOff: [...off] });
    await audit(tx, actor, "questionnaire.safety_messages", {
      entityType: "Questionnaire",
      entityId: id,
      summary: `Safety messages ${on ? "on" : "off"} for ${q.title}`,
    });
  });
}

export async function redFlagMessagesOn(key: string): Promise<boolean> {
  return !(await getSetting("clinical")).redFlagMessagesOff.includes(key);
}

export async function setQuestionnaireServices(actor: Actor, id: string, serviceIds: string[]) {
  assertCan(actor, "questionnaires.manage");
  await db.$transaction(async (tx) => {
    await tx.serviceQuestionnaire.deleteMany({
      where: { questionnaireId: id, serviceId: { notIn: serviceIds } },
    });
    for (const serviceId of serviceIds)
      await tx.serviceQuestionnaire.upsert({
        where: { serviceId_questionnaireId: { serviceId, questionnaireId: id } },
        update: {},
        create: { serviceId, questionnaireId: id },
      });
    await audit(tx, actor, "questionnaire.services", {
      entityType: "Questionnaire",
      entityId: id,
      summary: `Questionnaire assigned to ${serviceIds.length} service(s)`,
    });
  });
}

export async function createQuestionnaire(actor: Actor, title: string) {
  assertCan(actor, "questionnaires.manage");
  const key = slugify(title).slice(0, 40) || `q-${Date.now()}`;
  if (await db.questionnaire.findUnique({ where: { key } }))
    throw new DomainError("CONFLICT", "A questionnaire with that name exists.");
  return db.$transaction(async (tx) => {
    const q = await tx.questionnaire.create({
      data: { key, title: title.trim().slice(0, 120), description: "", sort: 500 },
    });
    await audit(tx, actor, "questionnaire.create", {
      entityType: "Questionnaire",
      entityId: q.id,
      summary: `Created questionnaire ${q.title}`,
    });
    return q;
  });
}
