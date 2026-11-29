import { staffOrNull } from "@/app/admin/_lib/auth";
import { downloadUpload } from "@/server/domain/uploads";
import { isDomainError } from "@/server/domain/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Decrypted patient document download (permission + ownership checked, audited). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await staffOrNull("clinical.view");
  if (!s) return new Response("Unauthorized", { status: 401 });
  try {
    const f = await downloadUpload(s.actor, (await ctx.params).id);
    return new Response(new Uint8Array(f.bytes), {
      headers: {
        "Content-Type": f.mimeType,
        "Content-Disposition": `attachment; filename="${f.name.replace(/"/g, "")}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (isDomainError(e)) return new Response(e.code, { status: e.code === "FORBIDDEN" ? 403 : 404 });
    throw e;
  }
}
