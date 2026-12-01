"use server";
import { after } from "next/server";
import { createEnquiry, EnquirySchema } from "@/server/domain/enquiries";
import { checkRate, rateLimitMessage } from "@/server/domain/security";
import { kickJobs } from "@/server/domain/jobs";
import { fieldErrors } from "@/lib/schemas/patient";
import { errorCopy, type ActionResult } from "@/lib/errors";

export async function sendEnquiry(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const parsed = EnquirySchema.safeParse({
    name: form.get("name"),
    email: form.get("email"),
    phone: form.get("phone") ?? undefined,
    message: form.get("message"),
    privacy: form.get("privacy") === "on",
    website: form.get("website") ?? "",
    startedAt: form.get("startedAt"),
  });
  if (!parsed.success)
    return {
      ok: false,
      error: "VALIDATION",
      message: errorCopy("VALIDATION"),
      fields: fieldErrors(parsed.error),
    };
  if (!(await checkRate("contactIp")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("contactIp") };
  await createEnquiry(parsed.data);
  after(kickJobs);
  return { ok: true, data: null };
}
