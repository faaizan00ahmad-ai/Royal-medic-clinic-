import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listServicesForAdmin } from "@/server/domain/admin-catalogue";
import { priceLabel } from "@/lib/format";

export const metadata = { title: "Services and prices" };

export default async function Services() {
  const { actor } = await requireStaff("services.manage");
  const services = await listServicesForAdmin(actor);
  return (
    <>
      <AdminHead
        title="Services and prices"
        intro="Add, rename, re-price or hide any service. Changes appear on the website and in booking within seconds."
      >
        <Link className="btn" href="/admin/services/new">
          Add a service
        </Link>
      </AdminHead>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Service</th>
              <th>Category</th>
              <th>Price</th>
              <th>Length</th>
              <th>Online booking</th>
              <th>On website</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.id}>
                <td>
                  <b>{s.name}</b>
                  <br />
                  <small className="mut">/services/{s.slug}</small>
                </td>
                <td>{s.category?.name ?? "—"}</td>
                <td>{s.priceCents !== null || s.priceText ? priceLabel(s) : "—"}</td>
                <td>{s.durationMin} min</td>
                <td>
                  {s.bookableOnline ? (
                    <span className="pill ok">Bookable</span>
                  ) : (
                    <span className="pill grey">Enquire</span>
                  )}
                </td>
                <td>{s.active ? "Yes" : <span className="pill warn">Hidden</span>}</td>
                <td>
                  <Link className="btn ghost sm" href={`/admin/services/${s.id}`}>
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
