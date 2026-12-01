"use server";
import { revalidatePath } from "next/cache";
import { runAdmin, str, bool, int } from "../../_lib/action";
import { LocationSchema, saveLocation, saveSettings } from "@/server/domain/admin-catalogue";
import { getSetting } from "@/server/infra/settings";
import { refreshReviews } from "@/server/domain/content/reviews";

export async function saveLocationAction(_p: unknown, f: FormData) {
  return runAdmin("settings.manage", async ({ actor }) => {
    await saveLocation(
      actor,
      LocationSchema.parse({
        name: str(f, "name"),
        addressLine1: str(f, "addressLine1"),
        addressLine2: str(f, "addressLine2"),
        town: str(f, "town"),
        eircode: str(f, "eircode"),
        phones: str(f, "phones"),
        email: str(f, "email"),
        accessibility: str(f, "accessibility"),
        googlePlaceId: str(f, "googlePlaceId"),
      }),
    );
    revalidatePath("/admin/settings");
    return null;
  });
}

export async function saveBookingAction(_p: unknown, f: FormData) {
  return runAdmin("settings.manage", async ({ actor }) => {
    const cur = await getSetting("booking");
    await saveSettings(actor, "booking", {
      ...cur,
      slotIntervalMin: int(f, "slotIntervalMin"),
      minNoticeMin: int(f, "minNoticeMin"),
      maxDaysAhead: int(f, "maxDaysAhead"),
      holdMinutes: int(f, "holdMinutes"),
      cancelWindowHours: int(f, "cancelWindowHours"),
      maxActiveBookingsPerPatient: int(f, "maxActiveBookingsPerPatient"),
      reminderOffsetsMin: str(f, "reminders")
        .split(",")
        .map((x) => Math.round(Number(x.trim()) * 60))
        .filter((n) => n > 0),
      medicalCardMode: str(f, "medicalCardMode") === "FREE" ? "FREE" : "CLINIC_ONLY",
      medicalCardNote: str(f, "medicalCardNote"),
    });
    const pol = await getSetting("policies");
    await saveSettings(actor, "policies", {
      ...pol,
      cancellationText: str(f, "cancellationText") || pol.cancellationText,
    });
    revalidatePath("/admin/settings");
    return null;
  });
}

export async function saveSecurityAction(_p: unknown, f: FormData) {
  return runAdmin("settings.manage", async ({ actor }) => {
    const sec = await getSetting("security");
    await saveSettings(actor, "security", {
      ...sec,
      require2fa: bool(f, "require2fa"),
      sessionIdleMin: int(f, "sessionIdleMin"),
    });
    const clin = await getSetting("clinical");
    const canAdmin =
      actor.user.role === "OWNER" ? bool(f, "adminCanViewClinical") : clin.adminCanViewClinical;
    await saveSettings(actor, "clinical", {
      ...clin,
      adminCanViewClinical: canAdmin,
      uploadsEnabled: bool(f, "uploadsEnabled"),
      maxUploadMB: int(f, "maxUploadMB"),
    });
    revalidatePath("/admin/settings");
    return null;
  });
}

export async function savePoliciesAction(_p: unknown, f: FormData) {
  return runAdmin("settings.manage", async ({ actor }) => {
    const pol = await getSetting("policies");
    await saveSettings(actor, "policies", {
      ...pol,
      privacyVersion: str(f, "privacyVersion"),
      termsVersion: str(f, "termsVersion"),
      cancellationVersion: str(f, "cancellationVersion"),
    });
    const reviews = await getSetting("reviews");
    await saveSettings(actor, "reviews", {
      ...reviews,
      placeId: str(f, "placeId"),
      profileUrl: str(f, "profileUrl"),
    });
    const seo = await getSetting("seo");
    await saveSettings(actor, "seo", {
      defaultTitle: str(f, "defaultTitle") || seo.defaultTitle,
      defaultDescription: str(f, "defaultDescription") || seo.defaultDescription,
    });
    revalidatePath("/admin/settings");
    return null;
  });
}

export async function refreshReviewsAction() {
  return runAdmin("settings.manage", async () => {
    const r = await refreshReviews();
    return r.ok ? "Reviews refreshed from Google." : `Reviews not refreshed (${r.reason ?? "error"}).`;
  });
}
