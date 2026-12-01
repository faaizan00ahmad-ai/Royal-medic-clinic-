"use server";
import { after } from "next/server";
import { z } from "zod";
import { cancelByPatient, rescheduleByPatient } from "@/server/domain/booking";
import { isDomainError, isLockContention } from "@/server/domain/errors";
import { checkRate, clientIpHash, rateLimitMessage } from "@/server/domain/security";
import { kickJobs } from "@/server/domain/jobs";
import { errorCopy, type ActionResult } from "@/lib/errors";

const Token = z.string().min(20).max(200);

export async function cancelAction(token: string, reason: string): Promise<ActionResult> {
  if (!Token.safeParse(token).success)
    return { ok: false, error: "NOT_FOUND", message: errorCopy("NOT_FOUND") };
  if (!(await checkRate("manageIp")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("manageIp") };
  try {
    await cancelByPatient(token, z.string().max(200).catch("").parse(reason), {
      type: "PATIENT",
      ipHash: await clientIpHash(),
    });
    after(kickJobs);
    return { ok: true, data: null };
  } catch (e) {
    const code = isDomainError(e) ? e.code : isLockContention(e) ? "SLOT_TAKEN" : "UNKNOWN";
    return { ok: false, error: code, message: errorCopy(code === "UNKNOWN" ? undefined : code) };
  }
}

export async function rescheduleAction(token: string, start: string): Promise<ActionResult> {
  if (!Token.safeParse(token).success || !z.string().datetime().safeParse(start).success)
    return { ok: false, error: "VALIDATION", message: errorCopy("SLOT_INVALID") };
  if (!(await checkRate("manageIp")))
    return { ok: false, error: "RATE_LIMITED", message: rateLimitMessage("manageIp") };
  try {
    await rescheduleByPatient(token, new Date(start), { type: "PATIENT", ipHash: await clientIpHash() });
    after(kickJobs);
    return { ok: true, data: null };
  } catch (e) {
    const code = isDomainError(e) ? e.code : isLockContention(e) ? "SLOT_TAKEN" : "UNKNOWN";
    return { ok: false, error: code, message: errorCopy(code === "UNKNOWN" ? undefined : code) };
  }
}
