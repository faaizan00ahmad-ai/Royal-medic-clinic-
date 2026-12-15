import { telHref } from "@/lib/format";

export interface PippoLinks {
  web: string;
  ios: string;
  android: string;
}

/**
 * Two-route booking: registered patients use Pippo (books straight into the clinic's
 * Socrates diary); new patients and private services book on this site. `webHref` is
 * null when online booking on this site is switched off (BOOKING_ROUTES=pippo).
 */
export function BookingChooser({
  pippo,
  webHref,
  clinicPhone,
}: {
  pippo: PippoLinks;
  webHref: string | null;
  clinicPhone: string;
}) {
  return (
    <div className="wrap chooser" style={{ maxWidth: 820 }}>
      <h1>Book an appointment</h1>
      <p className="lead" style={{ margin: "6px 0 18px" }}>
        Choose the option that fits you. Not sure? Call{" "}
        <a href={telHref(clinicPhone)}>{clinicPhone}</a> and we will book for you.
      </p>
      <div className="routes">
        <section className="card route" aria-labelledby="route-pippo">
          <p className="eyebrow">Already a patient here?</p>
          <h2 id="route-pippo">Book with Pippo</h2>
          <p>
            Registered patients book GP visits and order repeat prescriptions in the Pippo app. Your booking goes
            straight into our diary and you pay in the app.
          </p>
          <ul className="small">
            <li>First time? Register in Pippo, search for Royal Medics and enter your details as we have them.</li>
            <li>We approve new Pippo accounts, usually within one working day.</li>
          </ul>
          <div className="actions">
            <a className="btn" href={pippo.web} target="_blank" rel="noopener noreferrer">
              Book with Pippo
            </a>
            <a className="btn ghost sm" href={pippo.ios} target="_blank" rel="noopener noreferrer">
              App Store
            </a>
            <a className="btn ghost sm" href={pippo.android} target="_blank" rel="noopener noreferrer">
              Google Play
            </a>
          </div>
        </section>
        {webHref ? (
          <section className="card route" aria-labelledby="route-web">
            <p className="eyebrow">New patient or private service?</p>
            <h2 id="route-web">Book on our website</h2>
            <p>
              No account needed. See the price, pick a free time and confirm in minutes: ideal for a first visit,
              travel vaccines, medicals and other private services.
            </p>
            <ul className="small">
              <li>Pay online by card, or at the clinic where offered.</li>
              <li>You get a confirmation email with a link to manage your booking.</li>
            </ul>
            <div className="actions">
              <a className="btn" href={webHref}>
                Book on our website
              </a>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
