import { secondsUntilReset } from "@/server/infra/rateLimit";
import { NextResponse } from "next/server";
import { getNextAvailable, serviceBySlug } from "@/server/domain/availability";
import { checkRate } from "@/server/domain/security";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  if (!(await checkRate("availabilityIp")))
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...noStore, "Retry-After": String(secondsUntilReset("availabilityIp")) } },
    );
  const slug = new URL(req.url).searchParams.get("service") ?? "gp-consultation";
  if (!/^[a-z0-9-]{1,80}$/.test(slug))
    return NextResponse.json({ error: "VALIDATION" }, { status: 400, headers: noStore });
  const svc = await serviceBySlug(slug);
  if (!svc || !svc.active || !svc.bookableOnline)
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404, headers: noStore });
  const next = await getNextAvailable(svc.id);
  return NextResponse.json(next, { headers: noStore });
}
