"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAdmin, str, bool } from "../../_lib/action";
import {
  approvePublished,
  createQuestionnaire,
  publishDraft,
  saveDraftFor,
  setQuestionnaireActive,
  setQuestionnaireServices,
  setRedFlagMessages,
} from "@/server/domain/questionnaires/builder";

export async function saveDraftAction(questionnaireId: string, versionId: string | null, content: unknown) {
  return runAdmin("questionnaires.manage", async ({ actor }) => {
    await saveDraftFor(actor, questionnaireId, versionId, content);
    if (!versionId) revalidatePath(`/admin/questionnaires/${questionnaireId}`);
    return "Draft saved. Patients still see the published version until you publish.";
  });
}

export async function publishAction(_p: unknown, f: FormData) {
  return runAdmin("questionnaires.approve", async ({ actor }) => {
    await publishDraft(actor, str(f, "versionId"), bool(f, "approved"));
    revalidatePath("/admin/questionnaires");
    return "Published. New bookings use this version; past answers keep their original wording.";
  });
}

export async function approveAction(_p: unknown, f: FormData) {
  return runAdmin("questionnaires.approve", async ({ actor }) => {
    await approvePublished(actor, str(f, "versionId"));
    revalidatePath("/admin/questionnaires");
    return "Wording approved. It is shown to patients when they book.";
  });
}

export async function toggleAction(_p: unknown, f: FormData) {
  return runAdmin("questionnaires.manage", async ({ actor }) => {
    await setQuestionnaireActive(actor, str(f, "id"), str(f, "active") === "1");
    revalidatePath("/admin/questionnaires");
    return null;
  });
}

export async function safetyAction(_p: unknown, f: FormData) {
  return runAdmin("questionnaires.manage", async ({ actor }) => {
    await setRedFlagMessages(actor, str(f, "id"), bool(f, "on"));
    revalidatePath("/admin/questionnaires");
    return "Saved. Patients booking from now on see this setting.";
  });
}

export async function servicesAction(_p: unknown, f: FormData) {
  return runAdmin("questionnaires.manage", async ({ actor }) => {
    await setQuestionnaireServices(
      actor,
      str(f, "id"),
      f.getAll("serviceIds").filter((x): x is string => typeof x === "string"),
    );
    revalidatePath("/admin/questionnaires");
    return null;
  });
}

export async function createAction(_p: unknown, f: FormData) {
  const r = await runAdmin(
    "questionnaires.manage",
    async ({ actor }) => (await createQuestionnaire(actor, str(f, "title"))).id,
  );
  if (r.ok) redirect(`/admin/questionnaires/${r.data}`);
  return r;
}
