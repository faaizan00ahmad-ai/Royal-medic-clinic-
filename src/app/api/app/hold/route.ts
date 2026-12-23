import { z } from "zod";
import { createHold, extendHold, findHold, releaseHoldByToken } from "@/server/domain/booking";
import { serviceBySlug } from "@/server/domain/availability";
import { checkRate, rateLimitMessage } from "@/server/domain/security";
import { HoldRequestSchema } from "@/lib/schemas/booking";
import { errorCopy } from "@/lib/errors";
import { HoldToken, fail, failFrom, ok, readJson } from "../_shared";

export const dynamic = "force-dynamic";

const HoldBody = HoldRequestSchema.extend({ previousToken: HoldToken.optional() });
const TokenBody = z.object({ token: HoldToken });

/** Hold a time for 10 minutes while the patient fills in the booking (same as the website). */
export async function POST(req: Request) {
  const parsed = HoldBody.safeParse(await readJson(req));
  if (!parsed.success) return fail("VALIDATION", 400, errorCopy("SLOT_INVALID"));
  if (!(await checkRate("holdIp"))) return fail("RATE_LIMITED", 429, rateLimitMessage("holdIp"));
  const previous = parsed.data.previousToken;
  // Only an app that already holds a live slot may swap it freely; fresh holds are capped per IP.
  if (!(previous && (await findHold(previous))) && !(await checkRate("holdNewIp")))
    return fail("RATE_LIMITED", 429, rateLimitMessage("holdNewIp"));
  try {
    const svc = await serviceBySlug(parsed.data.serviceSlug);
    if (!svc || !svc.active || !svc.bookableOnline) return fail("NOT_BOOKABLE", 404);
    const hold = await createHold({
      serviceId: svc.id,
      doctorId: parsed.data.doctorId,
      start: new Date(parsed.data.start),
      previousToken: previous,
    });
    const view = await findHold(hold.token);
    return ok({
      token: hold.token,
      expiresAt: hold.expiresAt.toISOString(),
      startsAt: hold.startsAt.toISOString(),
      doctorName: view?.doctor.name ?? "",
      serviceSlug: svc.slug,
    });
  } catch (e) {
    return failFrom(e, "hold");
  }
}

/** Keep the held time a little longer (the patient is still typing). */
export async function PATCH(req: Request) {
  const parsed = TokenBody.safeParse(await readJson(req));
  if (!parsed.success) return fail("VALIDATION", 400);
  const next = await extendHold(parsed.data.token);
  if (!next) return fail("HOLD_EXPIRED", 410);
  return ok({ expiresAt: next.toISOString() });
}

/** Give the time back (the patient went back or closed the booking). */
export async function DELETE(req: Request) {
  const parsed = TokenBody.safeParse(await readJson(req));
  if (!parsed.success) return fail("VALIDATION", 400);
  await releaseHoldByToken(parsed.data.token);
  return ok(null);
}
