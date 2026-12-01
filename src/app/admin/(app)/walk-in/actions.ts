"use server";
import { staffOrNull } from "../../_lib/auth";
import { searchPatients } from "@/server/domain/booking/staff";
import { dbDateToStr } from "@/lib/time";

export async function searchPatientsAction(q: string): Promise<{ id: string; label: string }[]> {
  const s = await staffOrNull("patients.view");
  if (!s || typeof q !== "string" || q.length > 100) return [];
  const rows = await searchPatients(s.actor, q);
  return rows.map((p) => ({
    id: p.id,
    label: `${p.firstName} ${p.lastName} · ${dbDateToStr(p.dateOfBirth)} · ${p.mobile}`,
  }));
}
