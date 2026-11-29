import { NextResponse } from "next/server";
import { staffOrNull } from "@/app/admin/_lib/auth";
import { diaryVersion } from "@/server/domain/booking/staff";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await staffOrNull("appointments.view");
  if (!s) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await diaryVersion(s.actor), { headers: { "Cache-Control": "no-store" } });
}
