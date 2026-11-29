import "server-only";
import { Resend } from "resend";
import { db } from "../db";
import { env } from "../env";
import { log } from "../logger";
import type { MessageKind } from "@/generated/prisma/enums";

/**
 * Email transport. RESEND_API_KEY set -> Resend (EU region domain); otherwise a
 * console provider that stores a preview in MessageLog (dev only). Every send is
 * logged to MessageLog; idempotencyKey prevents double sends on job retries.
 */
export interface OutgoingEmail {
  kind: MessageKind;
  to: string;
  subject: string;
  text: string;
  html: string;
  appointmentId?: string | null;
  idempotencyKey?: string;
  replyTo?: string;
  attachments?: { filename: string; content: string; contentType: string }[];
}

let resend: Resend | undefined;

export async function sendEmail(msg: OutgoingEmail): Promise<{ status: "SENT" | "SKIPPED"; id?: string }> {
  if (msg.idempotencyKey) {
    const prior = await db.messageLog.findUnique({ where: { idempotencyKey: msg.idempotencyKey } });
    if (prior?.status === "SENT") return { status: "SKIPPED", id: prior.id };
  }
  const e = env();
  const provider = e.RESEND_API_KEY ? "resend" : "console";
  const row = msg.idempotencyKey
    ? await db.messageLog.upsert({
        where: { idempotencyKey: msg.idempotencyKey },
        create: {
          kind: msg.kind,
          to: msg.to,
          subject: msg.subject,
          appointmentId: msg.appointmentId ?? null,
          provider,
          idempotencyKey: msg.idempotencyKey,
        },
        update: { status: "QUEUED", error: null },
      })
    : await db.messageLog.create({
        data: { kind: msg.kind, to: msg.to, subject: msg.subject, appointmentId: msg.appointmentId ?? null, provider },
      });

  try {
    let providerMessageId: string | null = null;
    if (provider === "resend") {
      resend ??= new Resend(e.RESEND_API_KEY);
      const res = await resend.emails.send(
        {
          from: e.EMAIL_FROM,
          to: msg.to,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          replyTo: msg.replyTo,
          attachments: msg.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.contentType })),
        },
        msg.idempotencyKey ? { idempotencyKey: msg.idempotencyKey } : undefined,
      );
      if (res.error) throw new Error(res.error.message);
      providerMessageId = res.data?.id ?? null;
    } else if (process.env.NODE_ENV !== "test") {
      // Dev console provider: show that an email was "sent" without printing personal data.
      console.warn(`[email:console] ${msg.kind} -> MessageLog ${row.id} (subject: ${msg.subject.slice(0, 60)})`);
    }
    await db.messageLog.update({
      where: { id: row.id },
      data: {
        status: "SENT",
        sentAt: new Date(),
        providerMessageId,
        // Preview kept only for the console provider (dev), so the OTP and links can be read in admin.
        bodyPreview: provider === "console" ? msg.text.slice(0, 4000) : null,
      },
    });
    return { status: "SENT", id: row.id };
  } catch (err) {
    await db.messageLog.update({
      where: { id: row.id },
      data: { status: "FAILED", error: (err instanceof Error ? err.message : String(err)).slice(0, 500) },
    });
    log.error("email.failed", { messageId: row.id, kind: msg.kind, err });
    throw err;
  }
}
