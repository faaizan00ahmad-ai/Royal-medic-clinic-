import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listAudit } from "@/server/domain/audit";
import { fmtWhen } from "@/lib/time";

export const metadata = { title: "Audit log" };

/** Quick filters by action prefix. */
const TYPES = [
  ["", "Everything"],
  ["auth.", "Sign-ins"],
  ["appointment.", "Appointments"],
  ["payment.", "Payments"],
  ["clinical.", "Health information viewed"],
  ["patient.", "Patients"],
  ["service.", "Services & prices"],
  ["settings.", "Settings"],
  ["staff.", "Staff"],
  ["export.", "Exports"],
  ["privacy.", "Privacy"],
] as const;

export default async function Audit({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; before?: string; t?: string }>;
}) {
  await requireStaff("audit.view");
  const sp = await searchParams;
  const type = TYPES.find(([k]) => k === sp.t)?.[0] ?? "";
  const rows = await listAudit({
    action: type || undefined,
    q: sp.q?.slice(0, 100),
    take: 100,
    before: sp.before && /^\d+$/.test(sp.before) ? BigInt(sp.before) : undefined,
  });
  return (
    <>
      <AdminHead
        title="Audit log"
        intro="Every change, sign-in, export and view of health information. Entries cannot be edited or deleted."
      >
        <form method="post" action={`/api/admin/export/audit${sp.q ? `?q=${encodeURIComponent(sp.q)}` : ""}`}>
          <button className="btn ghost" type="submit">
            Download CSV
          </button>
        </form>
      </AdminHead>
      <div className="chipbar" role="group" aria-label="Type" style={{ marginBottom: 10 }}>
        {TYPES.map(([k, l]) => (
          <Link
            key={l}
            href={`?${new URLSearchParams({ ...(k ? { t: k } : {}), ...(sp.q ? { q: sp.q } : {}) }).toString()}`}
            className={`fchip${type === k ? " on" : ""}`}
            aria-current={type === k ? "true" : undefined}
          >
            {l}
          </Link>
        ))}
      </div>
      <form method="get" className="row filterrow" style={{ marginBottom: 12 }}>
        {type ? <input type="hidden" name="t" value={type} /> : null}
        <label className="search" style={{ maxWidth: 380 }}>
          <span className="sr-only">Search the audit log</span>
          <Icon name="search" />
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search (e.g. cancel, RM-7K3Q9P, login)" />
        </label>
        <button className="btn ghost sm" type="submit">
          Search
        </button>
      </form>
      <div className="tablewrap stack">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Who</th>
              <th>What</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length ? (
              <tr>
                <td colSpan={4} className="mut">
                  Nothing found.
                </td>
              </tr>
            ) : null}
            {rows.map((r) => (
              <tr key={r.id}>
                <td data-label="When" style={{ whiteSpace: "nowrap" }}>
                  {fmtWhen(r.at)}
                </td>
                <td data-label="Who">{r.who}</td>
                <td data-label="What">{r.summary}</td>
                <td data-label="Action">
                  <code className="small">{r.action}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 100 ? (
        <p>
          <a
            className="btn ghost sm"
            href={`?${new URLSearchParams({ ...(type ? { t: type } : {}), ...(sp.q ? { q: sp.q } : {}), before: rows[rows.length - 1]!.id }).toString()}`}
          >
            Older entries
          </a>
        </p>
      ) : null}
    </>
  );
}
