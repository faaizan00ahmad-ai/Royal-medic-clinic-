import "server-only";
import { db } from "@/server/infra/db";
import { getSetting } from "@/server/infra/settings";

/** Bookable doctors per service (live; tiny query). */
export async function bookableDoctorsByService(): Promise<Record<string, { id: string; name: string }[]>> {
  const rows = await db.doctorService.findMany({
    where: { doctor: { bookableOnline: true } },
    include: { doctor: { select: { id: true, name: true, sort: true } } },
  });
  const out: Record<string, { id: string; name: string; sort: number }[]> = {};
  for (const r of rows) (out[r.serviceId] ??= []).push(r.doctor);
  return Object.fromEntries(
    Object.entries(out).map(([k, v]) => [
      k,
      v.sort((a, b) => a.sort - b.sort).map(({ id, name }) => ({ id, name })),
    ]),
  );
}

export async function getBookingSettings() {
  const [booking, policies, clinical] = await Promise.all([
    getSetting("booking"),
    getSetting("policies"),
    getSetting("clinical"),
  ]);
  return { booking, policies, clinical };
}
