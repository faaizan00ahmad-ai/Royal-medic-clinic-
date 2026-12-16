import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listEnquiries, setEnquiryStatus } from "@/server/domain/enquiries";
import { runAdmin, str } from "../../_lib/action";
import { revalidatePath } from "next/cache";
import { fmtWhen } from "@/lib/time";
import { initials } from "@/lib/format";

export const metadata = { title: "Enquiries" };

async function setStatus(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("enquiries.manage", async ({ actor }) => {
    const s = str(f, "status");
    await setEnquiryStatus(actor, str(f, "id"), s === "REPLIED" ? "REPLIED" : s === "NEW" ? "NEW" : "CLOSED");
    revalidatePath("/admin", "layout");
    return "Updated.";
  });
}

const TABS = [
  ["open", "New"],
  ["replied", "Replied"],
  ["closed", "Closed"],
  ["all", "All"],
] as const;

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { actor } = await requireStaff("enquiries.manage");
  const all = await listEnquiries(actor);
  const { show = "open" } = await searchParams;
  const want = { open: "NEW", replied: "REPLIED", closed: "CLOSED" }[show];
  const list = want ? all.filter((x) => x.status === want) : all;
  const count = (k: string) =>
    k === "all"
      ? all.length
      : all.filter((x) => x.status === { open: "NEW", replied: "REPLIED", closed: "CLOSED" }[k]).length;
  return (
    <>
      <AdminHead title="Enquiries" intro="Messages from the website contact form." />
      <div className="chipbar" role="group" aria-label="Show" style={{ marginBottom: 12 }}>
        {TABS.map(([k, l]) => (
          <Link
            key={k}
            href={`?show=${k}`}
            className={`fchip${show === k ? " on" : ""}`}
            aria-current={show === k ? "true" : undefined}
          >
            {l} ({count(k)})
          </Link>
        ))}
      </div>
      <div className="card">
        {list.length ? (
          list.map((x) => (
            <div
              className="li"
              style={{ cursor: "default", alignItems: "flex-start", borderRadius: 20 }}
              key={x.id}
            >
              <span className="ico">{initials(x.name)}</span>
              <span style={{ flex: 1 }}>
                <b>
                  {x.name}{" "}
                  <span
                    className={`st ${x.status === "NEW" ? "new" : x.status === "REPLIED" ? "conf" : "done"}`}
                  >
                    {x.status.toLowerCase()}
                  </span>
                </b>
                <small>
                  {x.email}
                  {x.phone ? ` · ${x.phone}` : ""} · {fmtWhen(x.createdAt)}
                </small>
                <span style={{ display: "block", marginTop: 6, whiteSpace: "pre-wrap" }}>{x.message}</span>
                <span className="actions" style={{ marginTop: 10 }}>
                  <a
                    className="btn ghost sm"
                    href={`mailto:${x.email}?subject=${encodeURIComponent("Your message to Royal Medics")}`}
                  >
                    Reply by email
                  </a>
                  {x.phone ? (
                    <a className="btn ghost sm" href={`tel:${x.phone.replace(/[^\d+]/g, "")}`}>
                      Call {x.phone}
                    </a>
                  ) : null}
                  <ActionForm action={setStatus} className="inline">
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="status" value="REPLIED" />
                    <Submit className="btn ghost sm">Mark replied</Submit>
                  </ActionForm>
                  <ActionForm action={setStatus} className="inline">
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="status" value="CLOSED" />
                    <Submit className="btn ghost sm">Close</Submit>
                  </ActionForm>
                </span>
              </span>
            </div>
          ))
        ) : (
          <p className="mut">{all.length ? "Nothing here." : "No messages yet."}</p>
        )}
      </div>
    </>
  );
}
