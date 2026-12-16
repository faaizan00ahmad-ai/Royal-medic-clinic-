import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { findHold } from "@/server/domain/booking";
import { deleteUploadForHold, processUpload } from "@/server/domain/uploads";
import { isDomainError } from "@/server/domain/errors";
import { checkRate, rateLimitMessage, sameOrigin } from "@/server/domain/security";
import { errorCopy } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Patient document upload, bound to the browser's active hold (rm_hold cookie). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ message: errorCopy("FORBIDDEN") }, 403);
  if (!(await checkRate("uploadIp"))) return json({ message: rateLimitMessage("uploadIp") }, 429);
  const hold = await findHold((await cookies()).get("rm_hold")?.value);
  if (!hold) return json({ message: errorCopy("HOLD_EXPIRED") }, 401);
  const len = Number(req.headers.get("content-length") ?? 0);
  // Vercel functions refuse bodies over 4.5 MB, so the real ceiling is 4 MB (plus form overhead).
  if (len > 4.4 * 1024 * 1024) return json({ message: "Files must be 4 MB or smaller." }, 413);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ message: "The upload could not be read." }, 400);
  }
  const file = form.get("file");
  const questionKey = form.get("questionKey");
  if (!(file instanceof File)) return json({ message: "Please choose a file." }, 400);
  try {
    const r = await processUpload({
      appointmentId: hold.id,
      questionKey:
        typeof questionKey === "string" && /^[a-z0-9_]{1,64}$/.test(questionKey) ? questionKey : null,
      fileName: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    return json(r);
  } catch (e) {
    if (isDomainError(e)) return json({ message: e.message !== e.code ? e.message : errorCopy(e.code) }, 400);
    throw e;
  }
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return json({ message: errorCopy("FORBIDDEN") }, 403);
  const hold = await findHold((await cookies()).get("rm_hold")?.value);
  const id = new URL(req.url).searchParams.get("id");
  if (!hold || !id || !/^[a-z0-9]{10,40}$/.test(id)) return json({ ok: false }, 400);
  await deleteUploadForHold(hold.id, id);
  return json({ ok: true });
}
