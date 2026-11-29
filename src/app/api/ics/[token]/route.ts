import { icsForToken } from "@/server/domain/booking";
import { checkRate } from "@/server/domain/security";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  if (!(await checkRate("manageIp"))) return new Response("Too many requests", { status: 429 });
  const ics = await icsForToken((await ctx.params).token);
  if (!ics) return new Response("Not found", { status: 404 });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="royal-medics-appointment.ics"',
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
