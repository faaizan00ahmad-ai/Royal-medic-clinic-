import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";

export const metadata = { title: "Export" };

export default async function Export() {
  await requireStaff("export.data");
  const items: [string, string, string][] = [
    ["appointments", "Appointments", "Every booking with patient name, service, status and payment."],
    ["patients", "Patients", "Registration details (no health answers)."],
    ["payments", "Payments", "Online and clinic payments, refunds and receipt numbers."],
    ["enquiries", "Enquiries", "Contact form messages."],
    ["audit", "Audit log", "Who did what and when."],
  ];
  return (
    <>
      <AdminHead
        title="Export"
        intro="Download your data as spreadsheets (CSV). Each export is recorded in the audit log."
      />
      <p className="alert">
        These files contain personal data. Store them securely and delete them when no longer needed. Health
        answers are exported per patient from the Privacy page or per appointment from the clinician view.
      </p>
      <div className="grid g2">
        {items.map(([k, t, d]) => (
          <div className="card" key={k}>
            <h2 style={{ fontSize: "1.05rem" }}>{t}</h2>
            <p className="small mut">{d}</p>
            <form method="post" action={`/api/admin/export/${k}`}>
              <button className="btn ghost sm" type="submit">
                Download CSV
              </button>
            </form>
          </div>
        ))}
      </div>
    </>
  );
}
