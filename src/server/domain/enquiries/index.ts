import "server-only";
import { z } from "zod";
import { db } from "@/server/infra/db";
import { enqueue } from "@/server/infra/jobs";
import { getSetting } from "@/server/infra/settings";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan } from "../staff/permissions";

export const EnquirySchema = z.object({
  name: z.string().trim().min(1, "Please enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  phone: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform((v) => v || undefined),
  message: z.string().trim().min(5, "Please write a short message").max(2000),
  privacy: z.literal(true, { message: "Please confirm you have read the privacy notice" }),
  website: z.string().max(0).optional(), // honeypot: must stay empty
  startedAt: z.coerce.number().int(),
});
export type EnquiryInput = z.infer<typeof EnquirySchema>;

/** Contact form -> Enquiry + consent record + autoreply/clinic notification jobs. */
export async function createEnquiry(input: EnquiryInput): Promise<{ id: string | null }> {
  // Bots: honeypot filled or submitted faster than 3 s. Pretend success.
  if (input.website || Date.now() - input.startedAt < 3000) return { id: null };
  const policies = await getSetting("policies");
  const id = await db.$transaction(async (tx) => {
    const e = await tx.enquiry.create({
      data: { name: input.name, email: input.email, phone: input.phone ?? null, message: input.message },
    });
    await tx.consentRecord.create({
      data: {
        type: "PRIVACY_NOTICE",
        granted: true,
        policyVersion: policies.privacyVersion,
        enquiryId: e.id,
        source: "contact",
      },
    });
    await enqueue(tx, [
      {
        type: "email.send",
        payload: { kind: "ENQUIRY_AUTOREPLY", enquiryId: e.id, key: `enq-auto:${e.id}` },
        idempotencyKey: `enq-auto:${e.id}`,
      },
      {
        type: "email.send",
        payload: { kind: "CLINIC_NOTIFICATION", enquiryId: e.id, key: `enq-clinic:${e.id}` },
        idempotencyKey: `enq-clinic:${e.id}`,
      },
    ]);
    return e.id;
  });
  return { id };
}

export async function listEnquiries(actor: Actor) {
  assertCan(actor, "enquiries.manage");
  return db.enquiry.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
}

export async function countNewEnquiries(): Promise<number> {
  return db.enquiry.count({ where: { status: "NEW" } });
}

export async function setEnquiryStatus(actor: Actor, id: string, status: "NEW" | "REPLIED" | "CLOSED") {
  const user = assertCan(actor, "enquiries.manage");
  await db.$transaction(async (tx) => {
    const e = await tx.enquiry
      .update({ where: { id }, data: { status, handledById: user.id } })
      .catch(() => null);
    if (!e) throw new DomainError("NOT_FOUND");
    await audit(tx, actor, "enquiry.status", {
      entityType: "Enquiry",
      entityId: id,
      summary: `Enquiry marked ${status.toLowerCase()}`,
    });
  });
}
