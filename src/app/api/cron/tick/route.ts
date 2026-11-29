import { NextResponse } from "next/server";
import { cronTick } from "@/server/domain/jobs";
import { cronAuthorized } from "@/server/domain/security/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Every minute (Vercel Cron): jobs, reminders, hold expiry, checkout reconciliation. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await cronTick());
}
