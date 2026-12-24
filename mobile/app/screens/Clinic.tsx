import type { Catalogue } from "../api";
import { WEEKDAYS, dateLabel, hhmm, telHref, todayDublin } from "../format";
import { Icon, Shield, TopBar, openExternal, openWeb } from "../ui";

export function Clinic({ cat }: { cat: Catalogue }) {
  const c = cat.clinic;
  const today = new Date(`${todayDublin()}T12:00:00Z`).getUTCDay();
  // Monday first, as Irish clinics list their hours.
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div className="screen">
      <TopBar title="The clinic" />
      <div className="pad">
        <div className="clinic-card">
          <Shield size={40} />
          <div>
            <h2>{c.name}</h2>
            <p>{c.address ?? `${c.town || "Dublin"} · full address to be confirmed`}</p>
          </div>
        </div>

        <div className="action-grid">
          {c.phones.map((p) => (
            <button key={p} className="action" onClick={() => openExternal(telHref(p))}>
              <Icon name="phone" />
              <span>Call</span>
              <small>{p}</small>
            </button>
          ))}
          <button className="action" onClick={() => openExternal(`mailto:${c.email}`)}>
            <Icon name="mail" />
            <span>Email</span>
            <small>{c.email}</small>
          </button>
          {c.directionsUrl ? (
            <button className="action" onClick={() => openExternal(c.directionsUrl!)}>
              <Icon name="pin" />
              <span>Directions</span>
              <small>Open in Maps</small>
            </button>
          ) : null}
        </div>

        <div className="card">
          <h3>Opening hours</h3>
          {order.map((wd) => {
            const day = c.hours.find((h) => h.weekday === wd);
            const open = day?.ranges.length;
            return (
              <div key={wd} className={`kv ${wd === today ? "today" : ""}`}>
                <span>
                  {WEEKDAYS[wd]}
                  {wd === today ? <em> · today</em> : null}
                </span>
                <b className={open ? "" : "muted"}>
                  {open ? day!.ranges.map(([a, b]) => `${hhmm(a)}–${hhmm(b)}`).join(", ") : "Closed"}
                </b>
              </div>
            );
          })}
          {c.closures.length ? (
            <p className="small">
              Closed: {c.closures.map((x) => dateLabel(x.startDate, { day: "numeric", month: "short" })).join(", ")}
            </p>
          ) : null}
        </div>

        {c.accessibility ? (
          <div className="card">
            <h3>Access</h3>
            <p>{c.accessibility}</p>
          </div>
        ) : null}

        <div className="emergency">
          <Icon name="alert" />
          <div>
            <b>Emergency?</b>
            <p>Call 112 or 999. Out of hours, contact your local GP out-of-hours service.</p>
          </div>
        </div>

        <div className="links">
          <button onClick={() => void openWeb("/")}>
            Visit our website <Icon name="ext" size={18} />
          </button>
          <button onClick={() => void openWeb("/privacy")}>
            Privacy notice <Icon name="ext" size={18} />
          </button>
          <button onClick={() => void openWeb("/terms")}>
            Booking terms <Icon name="ext" size={18} />
          </button>
        </div>
        <p className="small center">Royal Medics app 1.0</p>
      </div>
    </div>
  );
}
