import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { listServicesForAdmin } from "@/server/domain/admin-catalogue";
import { priceLabel } from "@/lib/format";
import { Icon } from "@/components/ui/Icon";
import { ActionForm } from "../../_lib/ActionForm";
import { toggleBookableAction } from "./actions";

export const metadata = { title: "Services and prices" };

export default async function Services({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string; q?: string }>;
}) {
  const { actor } = await requireStaff("services.manage");
  const all = await listServicesForAdmin(actor);
  const { cat = "", q = "" } = await searchParams;
  const cats = [...new Map(all.filter((s) => s.category).map((s) => [s.category!.slug, s.category!.name]))];
  const needle = q.trim().toLowerCase();
  const services = all.filter(
    (s) =>
      (!cat || s.category?.slug === cat) && (!needle || `${s.name} ${s.slug}`.toLowerCase().includes(needle)),
  );
  const href = (o: { cat?: string; q?: string }) => {
    const p = new URLSearchParams({ ...(cat ? { cat } : {}), ...(q ? { q } : {}), ...o });
    for (const [k, v] of [...p]) if (!v) p.delete(k);
    return `?${p.toString()}`;
  };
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
      <div className="toolbar" style={{ marginTop: 0 }}>
        <div className="chipbar" role="group" aria-label="Category">
          <Link
            className={`fchip${!cat ? " on" : ""}`}
            href={href({ cat: "" })}
            aria-current={!cat ? "true" : undefined}
          >
            All ({all.length})
          </Link>
          {cats.map(([slug, name]) => (
            <Link
              key={slug}
              className={`fchip${cat === slug ? " on" : ""}`}
              href={href({ cat: slug })}
              aria-current={cat === slug ? "true" : undefined}
            >
              {name}
            </Link>
          ))}
        </div>
        <form method="get" className="row filterrow">
          {cat ? <input type="hidden" name="cat" value={cat} /> : null}
          <label className="search">
            <span className="sr-only">Search services</span>
            <Icon name="search" />
            <input name="q" defaultValue={q} placeholder="Search services" />
          </label>
          <button className="btn ghost sm" type="submit">
            Search
          </button>
        </form>
      </div>
      <div className="tablewrap stack">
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
                <td data-label="Service">
                  <b>{s.name}</b>
                  <br />
                  <small className="mut">/services/{s.slug}</small>
                </td>
                <td data-label="Category">{s.category?.name ?? "—"}</td>
                <td data-label="Price">{s.priceCents !== null || s.priceText ? priceLabel(s) : "—"}</td>
                <td data-label="Length">{s.durationMin} min</td>
                <td data-label="Online booking">
                  <ActionForm action={toggleBookableAction} style={{ display: "inline" }}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="to" value={s.bookableOnline ? "off" : "on"} />
                    <button
                      type="submit"
                      className={`pill pillbtn ${s.bookableOnline ? "ok" : "grey"}`}
                      title={
                        s.bookableOnline ? "Click to switch to enquire only" : "Click to allow online booking"
                      }
                      aria-label={`${s.name}: ${s.bookableOnline ? "bookable online" : "enquire only"}. Switch`}
                    >
                      {s.bookableOnline ? "Bookable" : "Enquire"} ⇄
                    </button>
                  </ActionForm>
                </td>
                <td data-label="On website">
                  {s.active ? "Yes" : <span className="pill warn">Hidden</span>}
                </td>
                <td>
                  <Link className="btn ghost sm" href={`/admin/services/${s.id}`}>
                    Edit
                  </Link>
                </td>
              </tr>
            ))}
            {!services.length ? (
              <tr>
                <td colSpan={7} className="mut">
                  No services match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
