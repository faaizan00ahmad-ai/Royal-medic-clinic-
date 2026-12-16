import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { TestEmailButton } from "../_components/TestEmailButton";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { listTemplates, messageLog } from "@/server/domain/notifications/admin";
import { PLACEHOLDERS, SAMPLE_VALUES, TEMPLATE_LABELS, fillTemplate } from "@/lib/emailTemplates";
import { fmtWhen } from "@/lib/time";
import { saveTemplateAction, testTemplateAction } from "./actions";

export const metadata = { title: "Emails" };
export const dynamic = "force-dynamic";

export default async function Emails({
  searchParams,
}: {
  searchParams: Promise<{ log?: string; st?: string }>;
}) {
  const { actor } = await requireStaff("emails.manage");
  const sp = await searchParams;
  const [templates, all] = await Promise.all([listTemplates(actor), messageLog(actor, 60)]);
  const st = sp.st === "FAILED" || sp.st === "SENT" ? sp.st : "";
  const log = st ? all.filter((m) => m.status === st) : all;
  return (
    <>
      <AdminHead
        title="Emails"
        intro="The automatic emails patients receive. Health answers are never included."
      >
        <TestEmailButton />
      </AdminHead>
      <p className="note">
        Placeholders you can use: {PLACEHOLDERS.map((p) => `{${p}}`).join(" ")}. There is deliberately no
        placeholder for health information.
      </p>
      <div className="dash2">
        <div className="col">
          <div className="card">
            {templates.map((t) => (
              <div className="tpl" key={t.kind}>
                <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>{TEMPLATE_LABELS[t.kind]}</h2>
                <ActionForm action={saveTemplateAction}>
                  <input type="hidden" name="kind" value={t.kind} />
                  <label className="field">
                    Subject
                    <input name="subject" defaultValue={t.subject} maxLength={200} />
                  </label>
                  <label className="field">
                    Message
                    <textarea name="body" defaultValue={t.body} rows={6} />
                  </label>
                  <details style={{ boxShadow: "none", background: "#f7f8fb" }}>
                    <summary>Preview with sample details</summary>
                    <div className="pvw">
                      <b>{fillTemplate(t.subject, SAMPLE_VALUES)}</b>
                      {"\n\n"}
                      {fillTemplate(t.body, SAMPLE_VALUES)}
                    </div>
                  </details>
                  <Submit className="btn sm">Save</Submit>
                </ActionForm>
                <ActionForm action={testTemplateAction} style={{ marginTop: 6 }}>
                  <input type="hidden" name="kind" value={t.kind} />
                  <Submit className="btn ghost sm">Send me a test</Submit>
                </ActionForm>
              </div>
            ))}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>Email log</h2>
            <div className="chipbar" role="group" aria-label="Filter emails" style={{ marginBottom: 8 }}>
              {(
                [
                  ["", "All"],
                  ["SENT", "Sent"],
                  ["FAILED", "Failed"],
                ] as const
              ).map(([v, l]) => (
                <Link
                  key={l}
                  href={v ? `?st=${v}` : "?"}
                  className={`fchip${st === v ? " on" : ""}`}
                  aria-current={st === v ? "true" : undefined}
                >
                  {l} ({v ? all.filter((m) => m.status === v).length : all.length})
                </Link>
              ))}
            </div>
            <p className="small mut">
              Last 60 emails. Without an email provider configured (local development), the message text is
              kept here so you can read it.
            </p>
            {log.map((m) => (
              <details key={m.id} style={{ boxShadow: "none", background: "#f7f8fb" }} open={sp.log === m.id}>
                <summary>
                  <span className="small">
                    {fmtWhen(m.createdAt)} · {m.kind.replace(/_/g, " ").toLowerCase()} · {m.to} ·{" "}
                    <span
                      className={`pill ${m.status === "SENT" ? "ok" : m.status === "FAILED" ? "bad" : "grey"}`}
                    >
                      {m.status.toLowerCase()}
                    </span>
                  </span>
                </summary>
                <p className="small">
                  <b>{m.subject}</b>
                </p>
                {m.error ? <p className="small ferr">{m.error}</p> : null}
                {m.bodyPreview ? <pre className="pvw">{m.bodyPreview}</pre> : null}
              </details>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
