import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listRecentPatients } from "@/server/domain/patients/admin";
import { searchPatients } from "@/server/domain/booking/staff";
import { dbDateToStr, fmtDateStr } from "@/lib/time";
import { Icon } from "@/components/ui/Icon";
import { displayPhone } from "@/lib/format";

export const metadata = { title: "Patients" };

export default async function Patients({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { actor } = await requireStaff("patients.view");
  const { q = "" } = await searchParams;
  const list =
    q.trim().length >= 2 ? await searchPatients(actor, q.slice(0, 100)) : await listRecentPatients(actor);
  // Same name and date of birth twice usually means one person registered twice.
  const key = (p: (typeof list)[number]) =>
    `${p.firstName.trim().toLowerCase()}|${p.lastName.trim().toLowerCase()}|${dbDateToStr(p.dateOfBirth)}`;
  const seen = new Map<string, number>();
  for (const p of list) seen.set(key(p), (seen.get(key(p)) ?? 0) + 1);
  const dob = (d: Date) => fmtDateStr(dbDateToStr(d), { day: "numeric", month: "short", year: "numeric" });
  return (
    <>
      <AdminHead
        title="Patients"
        intro="Registration details. Health answers are only in the clinician view of each appointment."
      />
      <form method="get" className="row" style={{ marginBottom: 12 }}>
        <label className="search" style={{ maxWidth: 460 }}>
          <span className="sr-only">Search patients</span>
          <Icon name="search" />
          <input name="q" defaultValue={q} placeholder="Name, email, mobile or date of birth (DD/MM/YYYY)" />
        </label>
        <button className="btn ghost sm" type="submit">
          Search
        </button>
      </form>
      <div className="tablewrap stack">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Date of birth</th>
              <th>Mobile</th>
              <th>Email</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td data-label="Name">
                  <Link href={`/admin/patients/${p.id}`}>
                    {p.firstName} {p.lastName}
                  </Link>
                  {(seen.get(key(p)) ?? 0) > 1 ? (
                    <span className="pill warn" style={{ marginLeft: 6 }} title="Same name and date of birth">
                      Possible duplicate
                    </span>
                  ) : null}
                </td>
                <td data-label="Date of birth">{dob(p.dateOfBirth)}</td>
                <td data-label="Mobile">{p.mobile ? displayPhone(p.mobile) : ""}</td>
                <td data-label="Email" className="wrapany">
                  {p.email}
                </td>
              </tr>
            ))}
            {!list.length ? (
              <tr>
                <td colSpan={4} className="mut">
                  No patients found.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
