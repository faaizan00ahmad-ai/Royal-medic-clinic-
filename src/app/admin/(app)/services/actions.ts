"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAdmin, str, bool } from "../../_lib/action";
import {
  deleteService,
  saveService,
  ServiceSchema,
  setServiceBookable,
} from "@/server/domain/admin-catalogue";

export async function saveServiceAction(_p: unknown, f: FormData) {
  return runAdmin("services.manage", async ({ actor }) => {
    const id = str(f, "id") || null;
    const input = ServiceSchema.parse({
      name: str(f, "name"),
      slug: str(f, "slug"),
      categoryId: str(f, "categoryId"),
      shortDescription: str(f, "shortDescription"),
      body: str(f, "body"),
      highlights: str(f, "highlights"),
      durationMin: str(f, "durationMin"),
      bufferAfterMin: str(f, "bufferAfterMin") || "0",
      priceEuro: str(f, "priceEuro"),
      priceText: str(f, "priceText"),
      paymentMode: str(f, "paymentMode"),
      phone: bool(f, "phone"),
      inPerson: bool(f, "inPerson"),
      bookableOnline: bool(f, "bookableOnline"),
      active: bool(f, "active"),
      showOnPrices: bool(f, "showOnPrices"),
      requiresGeneralQuestionnaire: bool(f, "requiresGeneralQuestionnaire"),
      eligibilityNote: str(f, "eligibilityNote"),
      preVisitInstructions: str(f, "preVisitInstructions"),
      imageUrl: str(f, "imageUrl"),
      seoTitle: str(f, "seoTitle"),
      seoDescription: str(f, "seoDescription"),
      sort: str(f, "sort") || "100",
      doctorIds: f.getAll("doctorIds").filter((x): x is string => typeof x === "string"),
    });
    const s = await saveService(actor, id, input);
    revalidatePath("/admin/services");
    if (!id) redirect(`/admin/services/${s.id}?created=1`);
    return null;
  });
}

export async function deleteServiceAction(_p: unknown, f: FormData) {
  const r = await runAdmin("services.manage", async ({ actor }) => {
    await deleteService(actor, str(f, "id"));
    return null;
  });
  if (r.ok) redirect("/admin/services");
  return r;
}

export async function toggleBookableAction(_p: unknown, f: FormData) {
  return runAdmin("services.manage", async ({ actor }) => {
    const s = await setServiceBookable(actor, str(f, "id"), str(f, "to") === "on");
    revalidatePath("/admin/services");
    return s.bookableOnline ? `${s.name}: online booking on.` : `${s.name}: now "enquire" only.`;
  });
}
