import Link from "next/link";
import { Logo } from "@/components/site/Logo";
import { NavLinks, type NavItem } from "@/components/site/NavLinks";
import { Icon } from "@/components/ui/Icon";
import { CookieBanner, CookieSettingsLink } from "@/components/site/CookieBanner";
import { Analytics } from "@/components/site/Analytics";
import { JsonLd } from "@/components/site/JsonLd";
import { ShellFrame, TopBar } from "@/components/site/SiteChrome";
import { clinicJsonLd } from "@/components/site/seo";
import {
  addressLine,
  ga4Id,
  getClinicHours,
  getContent,
  getDoctors,
  getLocation,
  getReviews,
  getServices,
} from "@/server/domain/content";
import { telHref } from "@/lib/format";

const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/about", label: "About", icon: "user" },
  { href: "/services", label: "Services", icon: "grid" },
  { href: "/prices", label: "Prices", icon: "tag" },
  { href: "/faqs", label: "FAQs", icon: "help" },
  { href: "/contact", label: "Contact", icon: "mail" },
];

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [location, hours, banner, doctors, services, reviews] = await Promise.all([
    getLocation(),
    getClinicHours(),
    getContent("banner"),
    getDoctors(),
    getServices(),
    getReviews(),
  ]);
  const phone = location.phones[0] ?? "";
  const lead = doctors[0];
  const topServices = services.filter((s) => s.categorySlug !== "care").slice(0, 8);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <ShellFrame>
        {banner.on && banner.text ? (
          <div className="banner" role="status">
            {banner.text}
          </div>
        ) : null}
        <TopBar>
          <Logo />
          <NavLinks items={NAV} id="nav" label="Main" />
          <div className="tools" style={{ order: 2 }}>
            <Link
              className="circ staff"
              href="/admin/login"
              aria-label="Staff sign in"
              title="Staff sign in"
              prefetch={false}
            >
              <Icon name="lock" size={18} />
            </Link>
            <a className="circ" href={telHref(phone)} aria-label={`Call the clinic on ${phone}`}>
              <Icon name="phone" size={20} />
            </a>
            <Link className="btn" href="/book">
              Book now
            </Link>
          </div>
        </TopBar>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="site">
          <div className="fgrid">
            <div>
              <b>{location.name}</b>
              <p>
                {location.addressLine1}
                <br />
                {location.addressLine2}
                {location.addressLine2 ? <br /> : null}
                {location.town} {location.eircode}
              </p>
            </div>
            <div>
              <b>Contact</b>
              <p>
                {location.phones.map((p) => (
                  <a key={p} href={telHref(p)}>
                    {p}
                  </a>
                ))}
                <br />
                <a href={`mailto:${location.email}`}>{location.email}</a>
              </p>
            </div>
            <div>
              <b>Services</b>
              <p>
                {topServices.map((s, i) => (
                  <span key={s.slug}>
                    <Link href={`/services/${s.slug}`}>{s.name}</Link>
                    {i < topServices.length - 1 ? " · " : ""}
                  </span>
                ))}
                {" · "}
                <Link href="/evening-weekend-gp-waterford">Evening and weekend GP</Link>
              </p>
            </div>
            <div>
              <b>Legal</b>
              <p>
                <Link href="/privacy">Privacy</Link> <Link href="/terms">Terms</Link>{" "}
                <Link href="/cookies">Cookies</Link>{" "}
                <Link href="/cancellation-policy">Cancellation policy</Link>{" "}
                <Link href="/accessibility">Accessibility</Link> <CookieSettingsLink />
              </p>
            </div>
          </div>
          {lead ? (
            <p className="fine">
              {lead.name}, {lead.title}.{" "}
              {lead.imcNumber
                ? `Medical Council registration no. ${lead.imcNumber}.`
                : "Medical Council registration number to be confirmed."}
            </p>
          ) : null}
          <p className="fine">
            <b style={{ color: "var(--ink)" }}>This service is not for emergencies.</b> In an emergency call
            112 or 999. <span className="sr-only">{addressLine(location)}</span>
          </p>
          <p className="fine small">
            © {new Date().getFullYear()} {location.name}.{" "}
            <Link className="staffin" href="/admin/login" prefetch={false}>
              <Icon name="lock" size={14} /> Staff sign in
            </Link>
          </p>
        </footer>
      </ShellFrame>
      <div className="mbar">
        <a className="btn ghost" href={telHref(phone)}>
          Call
        </a>
        <Link className="btn" href="/book">
          Book now
        </Link>
      </div>
      <CookieBanner />
      <Analytics id={ga4Id()} />
      <JsonLd data={clinicJsonLd(location, hours, reviews)} />
    </>
  );
}
