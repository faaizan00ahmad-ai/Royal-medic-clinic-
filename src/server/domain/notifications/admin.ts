import "server-only";
import { db } from "@/server/infra/db";
import {
  DEFAULT_TEMPLATES,
  SAMPLE_VALUES,
  unknownPlaceholders,
  type TemplateKind,
} from "@/lib/emailTemplates";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan } from "../staff/permissions";
import { renderEmail } from "./index";
import { sendEmail } from "@/server/infra/email";

export async function listTemplates(actor: Actor) {
  assertCan(actor, "emails.manage");
  const rows = await db.messageTemplate.findMany({ where: { channel: "EMAIL", locale: "en" } });
  return (Object.keys(DEFAULT_TEMPLATES) as TemplateKind[]).map((kind) => {
    const r = rows.find((x) => x.kind === kind);
    return {
      kind,
      subject: r?.subject ?? DEFAULT_TEMPLATES[kind].subject,
      body: r?.body ?? DEFAULT_TEMPLATES[kind].body,
    };
  });
}

export async function saveTemplate(actor: Actor, kind: TemplateKind, subject: string, body: string) {
  assertCan(actor, "emails.manage");
  if (!(kind in DEFAULT_TEMPLATES)) throw new DomainError("VALIDATION");
  if (!subject.trim() || !body.trim())
    throw new DomainError("VALIDATION", "Subject and message cannot be empty.");
  const bad = unknownPlaceholders(`${subject} ${body}`);
  if (bad.length)
    throw new DomainError(
      "VALIDATION",
      `Unknown placeholder(s): ${bad.map((b) => `{${b}}`).join(", ")}. Health information can never be added to emails.`,
    );
  await db.$transaction(async (tx) => {
    await tx.messageTemplate.upsert({
      where: { kind_channel_locale: { kind, channel: "EMAIL", locale: "en" } },
      create: {
        kind,
        channel: "EMAIL",
        locale: "en",
        subject: subject.slice(0, 200),
        body: body.slice(0, 5000),
        updatedById: actor.type === "USER" ? actor.user.id : null,
      },
      update: {
        subject: subject.slice(0, 200),
        body: body.slice(0, 5000),
        updatedById: actor.type === "USER" ? actor.user.id : null,
      },
    });
    await audit(tx, actor, "email_template.update", {
      entityType: "MessageTemplate",
      entityId: kind,
      summary: `Updated email template: ${kind.toLowerCase()}`,
    });
  });
}

export async function previewTemplate(kind: TemplateKind, subject: string, body: string) {
  return renderEmail(kind, SAMPLE_VALUES, { subject, body });
}

export async function sendTestEmail(actor: Actor, kind: TemplateKind) {
  const user = assertCan(actor, "emails.manage");
  const t = (await listTemplates(actor)).find((x) => x.kind === kind);
  if (!t) throw new DomainError("NOT_FOUND");
  const r = await renderEmail(kind, { ...SAMPLE_VALUES, name: user.name }, t);
  await sendEmail({
    kind: "TEST",
    to: user.email,
    subject: `[Test] ${r.subject}`,
    text: r.text,
    html: r.html,
  });
}

export async function messageLog(actor: Actor, take = 100) {
  assertCan(actor, "emails.manage");
  return db.messageLog.findMany({
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      kind: true,
      to: true,
      subject: true,
      status: true,
      provider: true,
      createdAt: true,
      error: true,
      bodyPreview: true,
    },
  });
}

/** "Send test email" (OWNER/ADMIN): verifies the email provider end to end. Returns a readable outcome. */
export async function sendSetupTestEmail(actor: Actor): Promise<string> {
  const user = assertCan(actor, "emails.manage");
  const { selectEmailProvider } = await import("@/server/infra/email");
  const { env } = await import("@/server/infra/env");
  const provider = selectEmailProvider(env());
  const r = await renderEmail("TEST", { ...SAMPLE_VALUES, name: user.name });
  try {
    await sendEmail({ kind: "TEST", to: user.email, subject: r.subject, text: r.text, html: r.html });
  } catch (e) {
    return `Test email failed via ${provider}: ${e instanceof Error ? e.message : "unknown error"}`;
  }
  await audit(db, actor, "email.test", { summary: `Sent a test email via ${provider}` });
  return provider === "console"
    ? "No email provider is configured, so the test email was stored in Admin → Emails (not sent)."
    : `Test email sent via ${provider} to ${user.email}. Check the inbox (and spam folder).`;
}
