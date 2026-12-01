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

export default async function Enquiries() {
  const { actor } = await requireStaff("enquiries.manage");
  const list = await listEnquiries(actor);
  return (
    <>
      <AdminHead title="Enquiries" intro="Messages from the website contact form." />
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
          <p className="mut">No messages yet.</p>
        )}
      </div>
    </>
  );
}
