import { after } from "next/server";
import { submitBooking } from "@/server/domain/booking";
import { checkRate, clientIpHash, rateLimitMessage } from "@/server/domain/security";
import { kickJobs } from "@/server/domain/jobs";
import { BookingSubmitSchema } from "@/lib/schemas/booking";
import { fieldErrors } from "@/lib/schemas/patient";
import { HoldToken, fail, failFrom, ok, readJson } from "../_shared";

export const dynamic = "force-dynamic";

// The app always sends the patient's details (no "remember me" device cookie in the app).
const AppBookingSchema = BookingSubmitSchema.omit({
  useKnown: true,
  againToken: true,
  remember: true,
}).extend({
  holdToken: HoldToken,
});

/**
 * Confirm the held time: the same submitBooking as the website (patient record, questionnaire
 * validation and red flags, emails). Returns the manage link, or the payment page to open.
 */
export async function POST(req: Request) {
  const parsed = AppBookingSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail("VALIDATION", 422, undefined, fieldErrors(parsed.error));
  if (!(await checkRate("submitIp"))) return fail("RATE_LIMITED", 429, rateLimitMessage("submitIp"));
  if (!(await checkRate("submitIpDay"))) return fail("RATE_LIMITED", 429, rateLimitMessage("submitIpDay"));
  const { holdToken, ...input } = parsed.data;
  try {
    const res = await submitBooking(
      { ...input, useKnown: false, remember: false },
      { holdToken, actor: { type: "PATIENT", ipHash: await clientIpHash() } },
    );
    after(kickJobs);
    return res.kind === "confirmed"
      ? ok({ kind: "confirmed" as const, manageUrl: res.manageUrl })
      : ok({ kind: "checkout" as const, url: res.url });
  } catch (e) {
    return failFrom(e, "book");
  }
}
