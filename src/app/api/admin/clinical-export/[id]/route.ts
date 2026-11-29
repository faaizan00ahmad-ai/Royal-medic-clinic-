import { staffOrNull } from "@/app/admin/_lib/auth";
import { exportClinicalPacket } from "@/server/domain/clinical";
import { isDomainError } from "@/server/domain/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Per-appointment Socrates packet (PDF/JSON), streamed to the browser, never stored server-side. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await staffOrNull("clinical.view");
  if (!s) return new Response("Unauthorized", { status: 401 });
  const format = new URL(req.url).searchParams.get("format") === "json" ? "json" : "pdf";
  try {
    const { bytes, filename } = await exportClinicalPacket(s.actor, (await ctx.params).id, format);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": format === "json" ? "application/json" : "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (isDomainError(e)) return new Response(e.code, { status: e.code === "FORBIDDEN" ? 403 : 404 });
    throw e;
  }
}
