import { NextResponse } from "next/server";
import { cronDaily } from "@/server/domain/jobs";
import { cronAuthorized } from "@/server/domain/security/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** 03:00 daily: retention, purge short-lived rows, reviews refresh. */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await cronDaily());
}
