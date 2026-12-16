import { Icon } from "@/components/ui/Icon";
import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead, PayPill, StatusBadge } from "../../_lib/ui";
import { findOverlaps } from "@/lib/overlaps";
import { listAppointments, DIARY_STATUSES } from "@/server/domain/booking/staff";
import { addDays, fmtDateStr, fmtTime, isDateStr, localParts, todayLocal, weekdayOf } from "@/lib/time";
import { initials } from "@/lib/format";
import { StatusButtons } from "./[id]/Buttons";

export const metadata = { title: "Appointments" };

export default async function Appointments({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { actor } = await requireStaff("appointments.view");
  const sp = await searchParams;
  const view = sp.view === "week" ? "week" : "day";
  const date = sp.date && isDateStr(sp.date) ? sp.date : todayLocal(new Date());
  const weekStart = addDays(date, -((weekdayOf(date) + 6) % 7)); // Monday
  const from = view === "week" ? weekStart : date;
  const to = view === "week" ? addDays(weekStart, 6) : date;
  const list = await listAppointments(actor, { from, to, status: sp.status, search: sp.q });
  const overlaps = findOverlaps(list);
  const step = view === "week" ? 7 : 1;
  const qs = (o: Record<string, string>) =>
    new URLSearchParams({
      view,
      date,
      ...(sp.status ? { status: sp.status } : {}),
      ...(sp.q ? { q: sp.q } : {}),
      ...o,
    }).toString();

  return (
    <>
      <AdminHead title="Appointments" intro="Every online booking appears here the moment it is made.">
        <Link className="btn" href="/admin/walk-in">
          New walk-in / phone booking
        </Link>
      </AdminHead>
      <div className="toolbar" style={{ marginTop: 0 }}>
        <div className="chipbar" role="group" aria-label="View">
          <Link
            className={`fchip${view === "day" ? " on" : ""}`}
            href={`?${qs({ view: "day" })}`}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
          >
            Day
          </Link>
          <Link
            className={`fchip${view === "week" ? " on" : ""}`}
            href={`?${qs({ view: "week" })}`}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
          >
            Week
          </Link>
          <Link
            className="fchip"
            href={`?${qs({ date: addDays(date, -step) })}`}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
            aria-label="Previous"
          >
            ‹
          </Link>
          <Link
            className="fchip"
            href={`?${qs({ date: todayLocal(new Date()) })}`}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
          >
            Today
          </Link>
          <Link
            className="fchip"
            href={`?${qs({ view: "day", date: addDays(todayLocal(new Date()), 1) })}`}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
          >
            Tomorrow
          </Link>
          <Link
            className="fchip"
            href={`?${qs({ date: addDays(date, step) })}`}
            style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}
            aria-label="Next"
          >
            ›
          </Link>
        </div>
        <form className="row filterrow" method="get">
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="date" value={date} />
          <label className="sr-only" htmlFor="st">
            Status
          </label>
          <select id="st" name="status" className="sel2" defaultValue={sp.status ?? ""}>
            <option value="">All statuses</option>
            {DIARY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).replace("_", " ").toLowerCase()}
              </option>
            ))}
          </select>
          <label className="search" style={{ maxWidth: 260 }}>
            <span className="sr-only">Search by name or reference</span>
            <Icon name="search" />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Name or reference" />
          </label>
          <button className="btn ghost sm" type="submit">
            Filter
          </button>
        </form>
      </div>
      <h2 style={{ margin: "8px 0 12px" }}>
        {view === "week"
          ? `Week of ${fmtDateStr(from)}`
          : fmtDateStr(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
      </h2>
      {view === "week" ? (
        <div className="wk">
          {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => {
            const items = list.filter((a) => localParts(a.startsAt).date === d);
            return (
              <div className="col" key={d}>
                <Link href={`?${qs({ view: "day", date: d })}`}>
                  <b>{fmtDateStr(d)}</b>
                </Link>
                {items.map((a) => (
                  <Link
                    key={a.id}
                    className="card"
                    href={`/admin/appointments/${a.id}`}
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <b>{fmtTime(a.startsAt)}</b> {a.patient?.firstName} {a.patient?.lastName?.[0]}.
                    <br />
                    <small className="mut">{a.serviceName}</small>
                    <br />
                    <StatusBadge status={a.status} />
                    {overlaps.has(a.id) ? (
                      <span className="pill warn">Overlaps {overlaps.get(a.id)!.join(", ")}</span>
                    ) : null}
                  </Link>
                ))}
                {!items.length ? <small className="mut">None</small> : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="alist">
          {list.map((a) => (
            <div className="arow" key={a.id}>
              <span className="avatar" aria-hidden="true">
                {initials(`${a.patient?.firstName ?? "?"} ${a.patient?.lastName ?? ""}`)}
              </span>
              <div className="amain">
                <b>
                  <Link href={`/admin/appointments/${a.id}`} style={{ color: "inherit" }}>
                    {a.patient?.preferredName || a.patient?.firstName} {a.patient?.lastName}
                  </Link>{" "}
                  {a.source === "ONLINE" ? (
                    <span className="pill grey">online</span>
                  ) : (
                    <span className="pill grey">{a.source.toLowerCase()}</span>
                  )}
                </b>
                <small>
                  {a.reference} · {a.serviceName} · {a.doctor.name} · Health questions{" "}
                  {a.responses.length ? "✓" : "not completed"}
                </small>
              </div>
              <div className="awhen">
                <b>{fmtTime(a.startsAt)}</b>
                <small>{fmtDateStr(localParts(a.startsAt).date)}</small>
              </div>
              <div className="abadges">
                <StatusBadge status={a.status} />
                <PayPill status={a.paymentStatus} priceCents={a.priceCents} />
                {overlaps.has(a.id) ? (
                  <span className="pill warn">Overlaps {overlaps.get(a.id)!.join(", ")}</span>
                ) : null}
              </div>
              <div className="aact">
                <StatusButtons id={a.id} status={a.status} />
              </div>
            </div>
          ))}
          {!list.length ? <p className="mut">No appointments.</p> : null}
        </div>
      )}
    </>
  );
}
