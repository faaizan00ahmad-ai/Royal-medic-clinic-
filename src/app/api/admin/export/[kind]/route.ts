import { staffOrNull } from "@/app/admin/_lib/auth";
import { exportCsv, subjectAccessZip, type ExportKind } from "@/server/domain/privacy/admin";
import { isDomainError } from "@/server/domain/errors";
import { sameOrigin } from "@/server/domain/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS: ExportKind[] = ["appointments", "patients", "enquiries", "payments", "audit"];

/** CSV exports (formula-injection guarded) and subject-access zip downloads. Every export is audited. */
/** POST + same-origin only (V-4): exports are audited actions. */
export async function POST(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const { kind } = await ctx.params;
  const url = new URL(req.url);
  if (kind === "subject-access") {
    const s = await staffOrNull("privacy.manage");
    if (!s) return new Response("Unauthorized", { status: 401 });
    try {
      const { zip, filename } = await subjectAccessZip(s.actor, url.searchParams.get("patient") ?? "");
      return new Response(new Uint8Array(zip), {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (e) {
      if (isDomainError(e)) return new Response(e.code, { status: 404 });
      throw e;
    }
  }
  if (!KINDS.includes(kind as ExportKind)) return new Response("Not found", { status: 404 });
  const s = await staffOrNull(kind === "audit" ? "audit.view" : "export.data");
  if (!s) return new Response("Unauthorized", { status: 401 });
  const csv = await exportCsv(
    s.actor,
    kind as ExportKind,
    url.searchParams.get("q")?.slice(0, 100) ?? undefined,
  );
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="royal-medics-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
