import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listRecentPatients } from "@/server/domain/patients/admin";
import { searchPatients } from "@/server/domain/booking/staff";
import { dbDateToStr } from "@/lib/time";
import { displayPhone } from "@/lib/format";

export const metadata = { title: "Patients" };

export default async function Patients({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { actor } = await requireStaff("patients.view");
  const { q = "" } = await searchParams;
  const list =
    q.trim().length >= 2 ? await searchPatients(actor, q.slice(0, 100)) : await listRecentPatients(actor);
  return (
    <>
      <AdminHead
        title="Patients"
        intro="Registration details. Health answers are only in the clinician view of each appointment."
      />
      <form method="get" className="row" style={{ marginBottom: 12 }}>
        <label className="search" style={{ maxWidth: 420 }}>
          <span className="sr-only">Search patients</span>
          <input name="q" defaultValue={q} placeholder="Name, email, mobile or date of birth (YYYY-MM-DD)" />
        </label>
        <button className="btn ghost sm" type="submit">
          Search
        </button>
      </form>
      <div className="tablewrap">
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
                <td>
                  <Link href={`/admin/patients/${p.id}`}>
                    {p.firstName} {p.lastName}
                  </Link>
                </td>
                <td>{dbDateToStr(p.dateOfBirth)}</td>
                <td>{p.mobile ? displayPhone(p.mobile) : ""}</td>
                <td>{p.email}</td>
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
