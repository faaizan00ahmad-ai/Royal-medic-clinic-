import { z } from "zod";
import { PatientInputSchema, fieldErrors } from "@/lib/schemas/patient";
import { fail, ok, readJson } from "../_shared";

export const dynamic = "force-dynamic";

/**
 * Checks the patient's details on the details step, with the same rules as booking, so the app
 * can point at a wrong phone number or Eircode straight away. Stores nothing.
 */
export async function POST(req: Request) {
  const body = z.object({ patient: z.record(z.string(), z.unknown()) }).safeParse(await readJson(req));
  if (!body.success) return fail("VALIDATION", 400);
  const parsed = PatientInputSchema.safeParse(body.data.patient);
  if (!parsed.success)
    return fail("VALIDATION", 422, "Please check the highlighted details.", fieldErrors(parsed.error));
  return ok({ patient: parsed.data });
}
