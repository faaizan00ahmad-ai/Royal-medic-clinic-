import { NextResponse } from "next/server";
import { z } from "zod";
import { logCookieConsent } from "@/server/domain/privacy";
import { sameOrigin } from "@/server/domain/security";

export const dynamic = "force-dynamic";

const Body = z.object({
  id: z.string().min(8).max(64),
  v: z.string().max(20),
  analytics: z.boolean(),
  maps: z.boolean(),
});

/** Anonymous cookie-consent log (choice, banner version, timestamp). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ ok: false }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  await logCookieConsent(parsed.data);
  return NextResponse.json({ ok: true });
}
