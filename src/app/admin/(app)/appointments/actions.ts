"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAdmin, str, bool } from "../../_lib/action";
import {
  revokeLinks,
  setAppointmentStatus,
  setStaffNote,
  staffCancel,
  staffCreateBooking,
  staffReschedule,
  StaffBookingSchema,
} from "@/server/domain/booking/staff";
import { markPaidAtClinic, staffRefund } from "@/server/domain/payments";
import { kickJobs } from "@/server/domain/jobs";
import { localToUtc } from "@/lib/time";
import { parseEuroToCents } from "@/lib/format";
import type { ActionResult } from "@/lib/errors";

const Id = z.string().regex(/^[a-z0-9]{10,40}$/);

export async function statusAction(
  id: string,
  status: "CHECKED_IN" | "COMPLETED" | "NO_SHOW" | "CONFIRMED",
): Promise<ActionResult> {
  return runAdmin("appointments.manage", async ({ actor }) => {
    await setAppointmentStatus(actor, Id.parse(id), status);
    revalidatePath("/admin", "layout");
    return null;
  });
}

export async function markPaidAction(id: string, method: "cash" | "terminal"): Promise<ActionResult<string>> {
  return runAdmin("payments.markPaid", async ({ actor }) => {
    const n = await markPaidAtClinic(actor, Id.parse(id), method);
    revalidatePath("/admin", "layout");
    return `Marked paid. Receipt ${n} issued.`;
  });
}

export async function cancelAction(_p: unknown, f: FormData): Promise<ActionResult<string>> {
  return runAdmin("appointments.manage", async ({ actor }) => {
    const refundKind = str(f, "refund");
    const cents = refundKind === "partial" ? parseEuroToCents(str(f, "amount")) : null;
    await staffCancel(actor, Id.parse(str(f, "id")), {
      reason: str(f, "reason"),
      notify: bool(f, "notify"),
      refund: refundKind === "full" ? "full" : refundKind === "partial" && cents ? cents : "none",
    });
    after(kickJobs);
    revalidatePath("/admin", "layout");
    return "Cancelled. The time is free again.";
  });
}

export async function rescheduleAction(_p: unknown, f: FormData): Promise<ActionResult<string>> {
  return runAdmin("appointments.manage", async ({ actor }) => {
    const date = str(f, "date");
    const [h, m] = str(f, "time").split(":").map(Number);
    const start =
      /^\d{4}-\d{2}-\d{2}$/.test(date) && h !== undefined && m !== undefined
        ? localToUtc(date, h * 60 + m)
        : null;
    if (!start) throw new Error("Invalid time");
    await staffReschedule(actor, Id.parse(str(f, "id")), start, bool(f, "notify"));
    after(kickJobs);
    revalidatePath("/admin", "layout");
    return "Moved. The old time is free again.";
  });
}

export async function refundAction(_p: unknown, f: FormData): Promise<ActionResult<string>> {
  return runAdmin("payments.refund", async ({ actor }) => {
    const cents = parseEuroToCents(str(f, "amount"));
    if (!cents) throw new Error("Enter an amount");
    await staffRefund(actor, Id.parse(str(f, "id")), cents, str(f, "reason"));
    after(kickJobs);
    revalidatePath("/admin", "layout");
    return "Refund requested. It appears on the card in 5 to 10 days.";
  });
}

export async function linksAction(id: string, resend: boolean): Promise<ActionResult<string>> {
  return runAdmin("appointments.manage", async ({ actor }) => {
    await revokeLinks(actor, Id.parse(id), resend);
    after(kickJobs);
    return resend ? "Old links revoked and a new confirmation sent." : "Old links revoked.";
  });
}

export async function noteAction(_p: unknown, f: FormData): Promise<ActionResult> {
  return runAdmin("appointments.manage", async ({ actor }) => {
    await setStaffNote(actor, Id.parse(str(f, "id")), str(f, "note"));
    revalidatePath("/admin", "layout");
    return null;
  });
}

export async function walkInAction(_p: unknown, f: FormData): Promise<ActionResult<string>> {
  return runAdmin("appointments.manage", async ({ actor }) => {
    const existing = str(f, "existingPatientId");
    const input = StaffBookingSchema.parse({
      source: str(f, "source") || "WALKIN",
      serviceId: str(f, "serviceId"),
      doctorId: str(f, "doctorId"),
      date: str(f, "date"),
      time: str(f, "time"),
      existingPatientId: existing,
      patient: existing
        ? undefined
        : {
            firstName: str(f, "firstName"),
            lastName: str(f, "lastName"),
            dateOfBirth: str(f, "dateOfBirth"),
            sexAtBirth: str(f, "sexAtBirth"),
            mobile: str(f, "mobile"),
            email: str(f, "email"),
          },
      sendConfirmation: bool(f, "sendConfirmation"),
      note: str(f, "note") || undefined,
    });
    const a = await staffCreateBooking(actor, input);
    after(kickJobs);
    revalidatePath("/admin", "layout");
    return `Booked ${a.reference}. The time has gone from the website.`;
  });
}
