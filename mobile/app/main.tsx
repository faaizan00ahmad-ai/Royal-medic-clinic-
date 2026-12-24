import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { App as CapApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./styles.css";
import { loadCatalogue, type Catalogue, type Package } from "./api";
import { Icon, Shield, Spinner } from "./ui";
import { Home } from "./screens/Home";
import { Services } from "./screens/Services";
import { Appointments } from "./screens/Appointments";
import { Clinic } from "./screens/Clinic";
import { Booking } from "./screens/Booking";
import { PackageDetail } from "./screens/PackageDetail";

export type Tab = "home" | "services" | "appointments" | "clinic";

/** Navigation the screens can use. */
export interface Nav {
  tab: (t: Tab, opts?: { packages?: boolean }) => void;
  book: (serviceSlug?: string) => void;
  pkg: (p: Package) => void;
}

/** Android back button: the top-most open screen handles it first. */
const backStack: (() => boolean)[] = [];
export function useBack(handler: () => boolean, active = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const fn = () => ref.current();
    backStack.push(fn);
    return () => {
      const i = backStack.lastIndexOf(fn);
      if (i >= 0) backStack.splice(i, 1);
    };
  }, [active]);
}

function App() {
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [showPackages, setShowPackages] = useState(false);
  const [booking, setBooking] = useState<{ service?: string; key: number } | null>(null);
  const [pkg, setPkg] = useState<Package | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(() => {
    setError(null);
    loadCatalogue()
      .then((r) => {
        setCat(r.data);
        setOffline(r.offline);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => void SplashScreen.hide().catch(() => undefined));
  }, []);

  useEffect(load, [load]);

  // Back on a tab other than Home goes Home; on Home it leaves the app.
  useBack(() => {
    if (tab !== "home") {
      setTab("home");
      return true;
    }
    return false;
  });

  useEffect(() => {
    const sub = CapApp.addListener("backButton", () => {
      for (let i = backStack.length - 1; i >= 0; i--) if (backStack[i]!()) return;
      void CapApp.exitApp();
    });
    // Coming back to the app refreshes prices and times.
    const resume = CapApp.addListener("resume", () => {
      load();
      setRefreshKey((k) => k + 1);
    });
    return () => {
      void sub.then((s) => s.remove());
      void resume.then((s) => s.remove());
    };
  }, [load]);

  const nav: Nav = {
    tab: (t, o) => {
      setTab(t);
      setShowPackages(!!o?.packages);
      document.querySelector(".content")?.scrollTo({ top: 0 });
    },
    book: (service) => setBooking({ service, key: Date.now() }),
    pkg: setPkg,
  };

  if (!cat)
    return (
      <div className="boot">
        <Shield size={64} />
        <p className="boot-name">Royal Medics</p>
        {error ? (
          <div className="boot-error">
            <p>{error}</p>
            <button className="btn primary" onClick={load}>
              Try again
            </button>
            <p className="small">In an emergency, call 112 or 999.</p>
          </div>
        ) : (
          <Spinner />
        )}
      </div>
    );

  return (
    <div className="app">
      {offline ? (
        <button className="offline-bar" onClick={load}>
          You are offline. Showing saved prices. Tap to retry.
        </button>
      ) : null}
      {cat.demo ? <div className="demo-bar">Demo app: bookings are for testing only</div> : null}
      <main className="content">
        {tab === "home" ? <Home cat={cat} nav={nav} refreshKey={refreshKey} /> : null}
        {tab === "services" ? <Services cat={cat} nav={nav} initialPackages={showPackages} /> : null}
        {tab === "appointments" ? <Appointments nav={nav} /> : null}
        {tab === "clinic" ? <Clinic cat={cat} /> : null}
      </main>

      <nav className="tabbar" aria-label="Main">
        <TabBtn icon="home" label="Home" on={tab === "home"} onClick={() => nav.tab("home")} />
        <TabBtn icon="grid" label="Services" on={tab === "services"} onClick={() => nav.tab("services")} />
        <button className="tab-book" onClick={() => nav.book()} aria-label="Book an appointment">
          <span>
            <Icon name="plus" size={26} stroke={2.4} />
          </span>
          Book
        </button>
        <TabBtn icon="cal" label="My visits" on={tab === "appointments"} onClick={() => nav.tab("appointments")} />
        <TabBtn icon="pin" label="Clinic" on={tab === "clinic"} onClick={() => nav.tab("clinic")} />
      </nav>

      {pkg ? <PackageDetail p={pkg} cat={cat} onClose={() => setPkg(null)} /> : null}
      {booking ? (
        <Booking
          key={booking.key}
          cat={cat}
          initialService={booking.service}
          onClose={(done) => {
            setBooking(null);
            if (done) nav.tab("appointments");
          }}
        />
      ) : null}
    </div>
  );
}

function TabBtn({ icon, label, on, onClick }: { icon: string; label: string; on: boolean; onClick: () => void }) {
  return (
    <button className={`tab ${on ? "on" : ""}`} onClick={onClick} aria-current={on ? "page" : undefined}>
      <Icon name={icon} size={23} stroke={on ? 2.1 : 1.7} />
      <span>{label}</span>
    </button>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
