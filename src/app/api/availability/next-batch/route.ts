import { secondsUntilReset } from "@/server/infra/rateLimit";
import { NextResponse } from "next/server";
import { getNextAvailable, serviceBySlug } from "@/server/domain/availability";
import { checkRate } from "@/server/domain/security";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

/** GET /api/availability/next-batch?services=a,b,c (max 12) -> { [slug]: { date, t, start } | null }. Always live. */
export async function GET(req: Request) {
  if (!(await checkRate("availabilityIp")))
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...noStore, "Retry-After": String(secondsUntilReset("availabilityIp")) } },
    );
  const slugs = [
    ...new Set(
      (new URL(req.url).searchParams.get("services") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  if (!slugs.length || slugs.length > 12 || slugs.some((s) => !/^[a-z0-9-]{1,80}$/.test(s)))
    return NextResponse.json({ error: "VALIDATION" }, { status: 400, headers: noStore });
  const out: Record<string, { date: string; t: string; start: string } | null> = {};
  for (const slug of slugs) {
    const svc = await serviceBySlug(slug);
    if (!svc || !svc.active || !svc.bookableOnline) {
      out[slug] = null;
      continue;
    }
    const n = await getNextAvailable(svc.id);
    out[slug] = n?.date && n.t && n.start ? { date: n.date, t: n.t, start: n.start } : null;
  }
  return NextResponse.json(out, { headers: noStore });
}
