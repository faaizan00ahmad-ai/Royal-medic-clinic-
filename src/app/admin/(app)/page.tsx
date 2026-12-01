import Link from "next/link";
import { requireStaff } from "../_lib/auth";
import { dashboard } from "@/server/domain/dashboard";
import { can } from "@/server/domain/staff/permissions";
import { PayPill, StatusBadge, WeekChart } from "../_lib/ui";
import { formatEuro, initials } from "@/lib/format";
import { addDays, fmtDateStr, fmtTime, localParts, weekdayOf } from "@/lib/time";
import { MarkPaidButton } from "./appointments/[id]/Buttons";
import { TestEmailButton } from "./_components/TestEmailButton";

export const metadata = { title: "Dashboard" };
const N = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { user, actor } = await requireStaff("dashboard.view");
  const data = await dashboard(actor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(data.today, i));
  const counts = days.map(
    (d) => data.week.filter((a) => localParts(a.startsAt).date === d && a.status !== "NO_SHOW").length,
  );
  const sp = await searchParams;
  const sel =
    sp.d && days.includes(sp.d)
      ? sp.d
      : (days.find((d) => data.week.some((a) => localParts(a.startsAt).date === d)) ?? data.today);
  const dayList = data.week.filter((a) => localParts(a.startsAt).date === sel);
  const first = user.name.replace(/^Dr\.?\s+/i, "").split(" ")[0];
  const clinical = can(user, "clinical.view");
  return (
    <>
      {data.warnings.length && (user.role === "OWNER" || user.role === "ADMIN") ? (
        <div className="alert" role="status">
          <b>Before launch:</b>
          <ul style={{ margin: "6px 0 0" }}>
            {data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="dash3">
        <div className="col">
          <div className="hello">
            <h1>
              Hello,{" "}
              {user.role === "DOCTOR" || user.name.startsWith("Dr")
                ? `Dr ${user.name.replace(/^Dr\.?\s+/i, "").split(" ")[0]}`
                : first}
              !
            </h1>
            <p>Here is the clinic today.</p>
          </div>
          <div className="mini stat">
            <div className="card">
              <b>{data.upcoming}</b>upcoming
            </div>
            <div className="card">
              <b>{data.collect.length}</b>to collect
            </div>
            <div className="card">
              <b>{formatEuro(data.paidCents)}</b>paid this month
            </div>
            <div className="card">
              <b>{data.onlineThisMonth}</b>booked online
            </div>
          </div>
          <div className="row">
            <Link className="btn" href="/admin/walk-in">
              Walk-in or phone booking
            </Link>
            <Link className="btn ghost" href="/admin/appointments">
              Diary
            </Link>
          </div>
          {can(user, "emails.manage") ? <TestEmailButton /> : null}
        </div>
        <div className="col">
          <div className="card">
            <div className="cardhead">
              <h2 style={{ fontSize: "1.05rem" }}>Appointments this week</h2>
              <span className="sel">Next 7 days</span>
            </div>
            <WeekChart counts={counts} labels={days.map((d) => N[weekdayOf(d)]!)} />
          </div>
          <div className="card">
            <div className="cardhead">
              <h2 style={{ fontSize: "1.05rem" }}>To collect</h2>
              <span className="sel">{data.collect.length} unpaid</span>
            </div>
            {data.collect.length ? (
              data.collect.slice(0, 5).map((a) => (
                <div className="li" style={{ cursor: "default" }} key={a.id}>
                  <span className="ico">
                    {initials(`${a.patient?.firstName ?? ""} ${a.patient?.lastName ?? ""}`)}
                  </span>
                  <span>
                    <b>
                      <Link href={`/admin/appointments/${a.id}`} style={{ color: "inherit" }}>
                        {a.patient?.firstName} {a.patient?.lastName}
                      </Link>
                    </b>
                    <small>
                      {a.serviceName} · {fmtDateStr(localParts(a.startsAt).date)} {fmtTime(a.startsAt)} ·{" "}
                      {formatEuro(a.priceCents)}
                    </small>
                  </span>
                  {can(user, "payments.markPaid") ? <MarkPaidButton id={a.id} compact /> : null}
                </div>
              ))
            ) : (
              <p className="mut" style={{ margin: 0 }}>
                Nothing to collect.
              </p>
            )}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <div className="cardhead">
              <h2 style={{ fontSize: "1.05rem" }}>
                {user.role === "DOCTOR" ? "My next patients" : "Schedule"}
              </h2>
              <span className="sel">{fmtDateStr(sel, { month: "short" })}</span>
            </div>
            <div className="chips">
              {days.slice(0, 5).map((d) => (
                <Link
                  key={d}
                  className={`chip${d === sel ? " on" : ""}`}
                  href={`/admin?d=${d}`}
                  style={{ textDecoration: "none" }}
                  aria-current={d === sel ? "date" : undefined}
                >
                  {N[weekdayOf(d)]}
                  <span>{Number(d.slice(8))}</span>
                </Link>
              ))}
            </div>
            {dayList.length ? (
              dayList.map((a) => {
                const flag = clinical ? a.responses.find((r) => r.flagSeverity)?.flagSeverity : null;
                return (
                  <Link
                    className="appt"
                    key={a.id}
                    href={`/admin/appointments/${a.id}`}
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <span className="avatar">
                      {initials(`${a.patient?.firstName ?? "?"} ${a.patient?.lastName ?? ""}`)}
                    </span>
                    <b>
                      {a.patient?.preferredName || a.patient?.firstName} {a.patient?.lastName}
                      {flag ? (
                        <span
                          className={`pill ${flag === "emergency" ? "bad" : "warn"}`}
                          style={{ marginLeft: 6 }}
                        >
                          Safety flag
                        </span>
                      ) : null}
                    </b>
                    <small>{a.serviceName}</small>
                    <div className="foot">
                      <span>{fmtTime(a.startsAt)}</span>
                      <span className="row" style={{ gap: 4 }}>
                        <StatusBadge status={a.status} />
                        <PayPill status={a.paymentStatus} priceCents={a.priceCents} />
                      </span>
                    </div>
                  </Link>
                );
              })
            ) : (
              <p className="mut">No appointments this day.</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
