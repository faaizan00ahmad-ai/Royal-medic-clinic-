"use server";
import { revalidatePath } from "next/cache";
import { runAdmin, str } from "../../_lib/action";
import { saveTemplate, sendSetupTestEmail, sendTestEmail } from "@/server/domain/notifications/admin";
import type { TemplateKind } from "@/lib/emailTemplates";

export async function saveTemplateAction(_p: unknown, f: FormData) {
  return runAdmin("emails.manage", async ({ actor }) => {
    await saveTemplate(actor, str(f, "kind") as TemplateKind, str(f, "subject"), str(f, "body"));
    revalidatePath("/admin/emails");
    return "Saved. New emails use this wording.";
  });
}

export async function testTemplateAction(_p: unknown, f: FormData) {
  return runAdmin("emails.manage", async ({ actor }) => {
    await sendTestEmail(actor, str(f, "kind") as TemplateKind);
    return "Test email sent to your address.";
  });
}

export async function testEmailAction() {
  return runAdmin("emails.manage", async ({ actor }) => sendSetupTestEmail(actor));
}
