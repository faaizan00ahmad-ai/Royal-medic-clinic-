"use server";
import { revalidatePath } from "next/cache";
import { runAdmin, str } from "../../_lib/action";
import {
  addClosure,
  addBankHolidays,
  addExtraSession,
  ClosureSchema,
  deleteClosure,
  deleteExtraSession,
  DoctorSchema,
  saveDoctor,
  saveWeeklyHours,
} from "@/server/domain/admin-catalogue";
import { DomainError } from "@/server/domain/errors";
import { cancelBookingsInClosure } from "@/server/domain/booking/staff";
import { after } from "next/server";
import { kickJobs } from "@/server/domain/jobs";
import { hhmmToMinutes } from "@/lib/time";

/** "18:00-22:00, 09:00-12:30" -> ranges; blank = closed. */
function parseRanges(text: string, weekday: number) {
  if (!text.trim()) return [];
  return text.split(",").map((part) => {
    const [a, b] = part.split("-").map((x) => hhmmToMinutes(x.trim()));
    if (a === null || a === undefined || b === null || b === undefined || b <= a)
      throw new DomainError(
        "VALIDATION",
        `Check the hours for ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][weekday]}: use 18:00-22:00`,
      );
    return { weekday, startMin: a, endMin: b };
  });
}

export async function saveHoursAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    const doctorId = str(f, "doctorId") || null;
    const ranges = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => parseRanges(str(f, `d${d}`), d));
    const r = await saveWeeklyHours(actor, doctorId, ranges);
    revalidatePath("/admin/hours");
    return r.outside.length
      ? `Saved. ${r.outside.length} upcoming booking(s) are now outside these hours and were kept: ${r.outside.map((x) => x.reference).join(", ")}. Open them in Appointments to move or cancel.`
      : null;
  });
}

export async function addExtraAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    const s = hhmmToMinutes(str(f, "start"));
    const e = hhmmToMinutes(str(f, "end"));
    if (s === null || e === null) throw new DomainError("VALIDATION", "Enter start and end times.");
    await addExtraSession(actor, {
      doctorId: str(f, "doctorId"),
      date: str(f, "date"),
      startMin: s,
      endMin: e,
      note: str(f, "note") || undefined,
    });
    revalidatePath("/admin/hours");
    return "Extra session added. Those times are bookable now.";
  });
}

export async function deleteExtraAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    await deleteExtraSession(actor, str(f, "id"));
    revalidatePath("/admin/hours");
    return "Removed.";
  });
}

export async function addClosureAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    const partial = str(f, "start") && str(f, "end");
    const r = await addClosure(
      actor,
      ClosureSchema.parse({
        doctorId: str(f, "doctorId"),
        startDate: str(f, "startDate"),
        endDate: str(f, "endDate") || str(f, "startDate"),
        startMin: partial ? hhmmToMinutes(str(f, "start")) : null,
        endMin: partial ? hhmmToMinutes(str(f, "end")) : null,
        reason: str(f, "reason"),
        showOnSite: f.get("showOnSite") === "on",
      }),
    );
    revalidatePath("/admin/closed-days");
    return r.clashes.length
      ? `Closed. ${r.clashes.length} existing booking(s) fall inside this closure (${r.clashes.map((c) => c.reference).join(", ")}). Use “Cancel all and notify” below, or keep them.`
      : "Closed. Those days have gone from the booking page.";
  });
}

export async function addBankHolidaysAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    const year = Number(str(f, "year"));
    const r = await addBankHolidays(actor, year);
    revalidatePath("/admin/closed-days");
    return r.added
      ? `Added ${r.added} bank holiday(s) for ${year}.${r.skipped ? ` ${r.skipped} were already closed.` : ""}`
      : `All ${year} bank holidays are already closed.`;
  });
}

export async function deleteClosureAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    await deleteClosure(actor, str(f, "id"));
    revalidatePath("/admin/closed-days");
    return "Removed. Those times are bookable again.";
  });
}

export async function saveDoctorAction(_p: unknown, f: FormData) {
  return runAdmin("hours.manage", async ({ actor }) => {
    const id = str(f, "id") || null;
    await saveDoctor(
      actor,
      id,
      DoctorSchema.parse({
        name: str(f, "name"),
        title: str(f, "title"),
        qualifications: str(f, "qualifications"),
        imcNumber: str(f, "imcNumber"),
        bio: str(f, "bio"),
        expertise: str(f, "expertise"),
        yearsExperience: str(f, "yearsExperience") || undefined,
        photoUrl: str(f, "photoUrl"),
        showOnSite: f.get("showOnSite") === "on",
        bookableOnline: f.get("bookableOnline") === "on",
        sort: str(f, "sort") || "0",
      }),
    );
    revalidatePath("/admin/doctors");
    return null;
  });
}

export async function bulkCancelAction(_p: unknown, f: FormData) {
  return runAdmin("appointments.manage", async ({ actor }) => {
    const r = await cancelBookingsInClosure(actor, str(f, "closureId"), str(f, "reason"));
    after(kickJobs);
    revalidatePath("/admin", "layout");
    return r.failed.length
      ? `Cancelled ${r.cancelled}. Could not cancel: ${r.failed.join(", ")}.`
      : `Cancelled ${r.cancelled} booking(s). Patients are being emailed and online payments refunded.`;
  });
}
