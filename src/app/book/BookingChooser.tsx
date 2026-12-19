import { Icon } from "@/components/ui/Icon";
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
    <div className="wrap chooser">
      <header className="chooser-head">
        <h1>New patient, or already registered with us?</h1>
        <p>
          Not sure? Call <a href={telHref(clinicPhone)}>{clinicPhone}</a>
        </p>
      </header>

      <div className="routes">
        {webHref ? (
          <a className="route" href={webHref} aria-describedby="route-web-desc">
            <span className="route-ico" aria-hidden="true">
              <Icon name="cal" />
            </span>
            <span className="route-tag">New patients &amp; private services</span>
            <span className="route-title">Book online here</span>
            <span className="route-desc" id="route-web-desc">
              No account needed. Pick a time and confirm in 2 minutes.
            </span>
            <span className="route-cta">
              Book now <span aria-hidden="true">→</span>
            </span>
          </a>
        ) : null}

        <div className="route">
          <span className="route-ico" aria-hidden="true">
            <Icon name="user" />
          </span>
          <span className="route-tag">Registered patients</span>
          <span className="route-title">Book in the Pippo app</span>
          <span className="route-desc">Goes straight into our diary. Pay in the app.</span>
          <a className="route-cta" href={pippo.web} target="_blank" rel="noopener noreferrer">
            Open Pippo <span aria-hidden="true">↗</span>
          </a>
          <span className="route-stores">
            Get the app:{" "}
            <a href={pippo.ios} target="_blank" rel="noopener noreferrer">
              App Store
            </a>{" "}
            ·{" "}
            <a href={pippo.android} target="_blank" rel="noopener noreferrer">
              Google Play
            </a>
          </span>
        </div>
      </div>
      <p className="small mut chooser-foot">
        <b>Medical card or GP visit card?</b> Please phone <a href={telHref(clinicPhone)}>{clinicPhone}</a>{" "}
        before booking so we can confirm the fee.
      </p>
    </div>
  );
}
