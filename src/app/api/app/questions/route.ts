import { z } from "zod";
import { findHold } from "@/server/domain/booking";
import { resolveForService } from "@/server/domain/questionnaires/resolve";
import { HoldToken, fail, ok, readJson } from "../_shared";

export const dynamic = "force-dynamic";

/** The health questions for the held appointment's service (only approved ones on a live site). */
export async function POST(req: Request) {
  const parsed = z.object({ token: HoldToken }).safeParse(await readJson(req));
  if (!parsed.success) return fail("VALIDATION", 400);
  const hold = await findHold(parsed.data.token);
  if (!hold) return fail("HOLD_EXPIRED", 410);
  return ok({ questionnaires: await resolveForService(hold.serviceId) });
}
