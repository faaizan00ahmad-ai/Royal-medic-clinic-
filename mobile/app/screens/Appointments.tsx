import { useState } from "react";
import type { Nav } from "../main";
import { dateLabel, time } from "../format";
import { bookings, removeBooking, type SavedBooking } from "../store";
import { Icon, TopBar, openWeb } from "../ui";

export function Appointments({ nav }: { nav: Nav }) {
  const [list, setList] = useState(bookings);
  const now = Date.now();
  const upcoming = list.filter((b) => Date.parse(b.startsAt) >= now);
  const past = list.filter((b) => Date.parse(b.startsAt) < now).reverse();

  return (
    <div className="screen">
      <TopBar title="My visits" />
      {!list.length ? (
        <div className="empty-state">
          <span className="empty-icon">
            <Icon name="cal" size={34} />
          </span>
          <h2>No appointments yet</h2>
          <p>Appointments you book in this app appear here, with a link to change or cancel them.</p>
          <button className="btn primary" onClick={() => nav.book()}>
            Book an appointment
          </button>
        </div>
      ) : (
        <div className="pad">
          {upcoming.length ? <h2 className="list-head">Upcoming</h2> : null}
          {upcoming.map((b) => (
            <Visit key={b.id} b={b} />
          ))}
          {past.length ? <h2 className="list-head">Past</h2> : null}
          {past.map((b) => (
            <Visit
              key={b.id}
              b={b}
              past
              onRemove={() => {
                removeBooking(b.id);
                setList(bookings());
              }}
            />
          ))}
          <p className="small center">
            Booked on the website or by phone? Use the link in your confirmation email to manage it.
          </p>
        </div>
      )}
    </div>
  );
}

function Visit({ b, past, onRemove }: { b: SavedBooking; past?: boolean; onRemove?: () => void }) {
  const d = b.startsAt.slice(0, 10);
  return (
    <article className={`visit ${past ? "past" : ""}`}>
      <div className="visit-date">
        <span>{dateLabel(d, { weekday: "short" })}</span>
        <b>{dateLabel(d, { day: "numeric" })}</b>
        <span>{dateLabel(d, { month: "short" })}</span>
      </div>
      <div className="visit-main">
        <h3>{b.serviceName}</h3>
        <p>
          {time(b.startsAt)} · {b.durationMin} min · {b.doctorName}
        </p>
        <p className="muted">
          {b.patientName} · {b.price} · {b.checkoutUrl ? "Payment to complete" : b.payAt === "ONLINE" ? "Paid online" : "Pay at the clinic"}
        </p>
        <div className="visit-actions">
          {b.checkoutUrl && !past ? (
            <button className="btn primary small" onClick={() => void openWeb(b.checkoutUrl!)}>
              Complete payment
            </button>
          ) : null}
          {b.manageUrl ? (
            <button className="btn ghost small" onClick={() => void openWeb(b.manageUrl!)}>
              {past ? "View" : "Change or cancel"}
            </button>
          ) : null}
          {onRemove ? (
            <button className="btn text small" onClick={onRemove}>
              Remove
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
