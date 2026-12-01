import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listAudit } from "@/server/domain/audit";
import { fmtWhen } from "@/lib/time";

export const metadata = { title: "Audit log" };

export default async function Audit({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; before?: string }>;
}) {
  await requireStaff("audit.view");
  const sp = await searchParams;
  const rows = await listAudit({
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
      <form method="get" className="row" style={{ marginBottom: 12 }}>
        <label className="search" style={{ maxWidth: 380 }}>
          <span className="sr-only">Search the audit log</span>
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search (e.g. cancel, RM-7K3Q9P, login)" />
        </label>
        <button className="btn ghost sm" type="submit">
          Search
        </button>
      </form>
      <div className="tablewrap">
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
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: "nowrap" }}>{fmtWhen(r.at)}</td>
                <td>{r.who}</td>
                <td>{r.summary}</td>
                <td>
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
            href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), before: rows[rows.length - 1]!.id }).toString()}`}
          >
            Older entries
          </a>
        </p>
      ) : null}
    </>
  );
}
