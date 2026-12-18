import { Logo } from "@/components/site/Logo";
import { Icon } from "@/components/ui/Icon";
import { getLocation } from "@/server/domain/content";
import { paymentsAreMocked } from "@/server/domain/payments";
import { telHref } from "@/lib/format";
import { isDemo } from "@/server/infra/demo";

/** Focused layout for booking and manage pages: no analytics, no marketing nav. */
export async function MinimalShell({ children }: { children: React.ReactNode }) {
  const location = await getLocation();
  const phone = location.phones[0] ?? "";
  return (
    <div className="sanct">
      {paymentsAreMocked() && !isDemo() ? (
        <div className="testbar" role="status">
          TEST MODE: payments are simulated and no money is taken.
        </div>
      ) : null}
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="shell">
        <header className="topbar">
          <Logo />
          <div className="tools">
            <a className="btn ghost" href={telHref(phone)}>
              <Icon name="phone" /> <span>{phone}</span>
            </a>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="site">
          <p className="fine">
            {location.name}, {location.addressLine1}, {location.addressLine2}, {location.town}{" "}
            {location.eircode}
          </p>
          <p className="fine">
            <b style={{ color: "var(--ink)" }}>This service is not for emergencies.</b> In an emergency call
            112 or 999.
          </p>
        </footer>
      </div>
    </div>
  );
}
