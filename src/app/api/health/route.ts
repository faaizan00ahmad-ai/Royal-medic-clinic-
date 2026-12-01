import { NextResponse } from "next/server";
import { dbHealthy } from "@/server/domain/security/health";

export const dynamic = "force-dynamic";

/** Uptime check: database reachable. No secrets, versions or personal data. */
export async function GET() {
  const ok = await dbHealthy();
  return NextResponse.json(
    { ok, db: ok ? "up" : "down" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
