import { secondsUntilReset } from "@/server/infra/rateLimit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAvailability, serviceBySlug } from "@/server/domain/availability";
import { checkRate } from "@/server/domain/security";
import { isDateStr } from "@/lib/time";

export const dynamic = "force-dynamic";

const Query = z.object({
  service: z.string().regex(/^[a-z0-9-]{1,80}$/),
  doctor: z
    .string()
    .regex(/^(any|[a-z0-9]{10,40})$/)
    .default("any"),
  from: z.string().refine(isDateStr).optional(),
  days: z.coerce.number().int().min(1).max(31).default(10),
});

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  if (!(await checkRate("availabilityIp")))
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...noStore, "Retry-After": String(secondsUntilReset("availabilityIp")) } },
    );
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return NextResponse.json({ error: "VALIDATION" }, { status: 400, headers: noStore });
  const svc = await serviceBySlug(q.data.service);
  if (!svc || !svc.active || !svc.bookableOnline)
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const res = await getAvailability({
    serviceId: svc.id,
    doctorId: q.data.doctor,
    fromDate: q.data.from,
    days: q.data.days,
  });
  if (!res) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  return NextResponse.json(res, { headers: noStore });
}
