import Link from "next/link";
import { preconnect } from "react-dom";
import { Logo } from "@/components/site/Logo";
import { NavLinks, type NavItem } from "@/components/site/NavLinks";
import { Icon } from "@/components/ui/Icon";
import { CookieBanner, CookieSettingsLink } from "@/components/site/CookieBanner";
import { Reveal } from "@/components/site/Reveal";
import { Scroll3D } from "@/components/motion/Scroll3D";
import { WarmUp } from "@/components/site/WarmUp";
import { Analytics } from "@/components/site/Analytics";
import { JsonLd } from "@/components/site/JsonLd";
import { ShellFrame, TopBar } from "@/components/site/SiteChrome";
import { clinicJsonLd } from "@/components/site/seo";
import {
  ga4Id,
  getClinicHours,
  getContent,
  getDoctors,
  getLocation,
  getReviews,
  getServices,
} from "@/server/domain/content";
import { telHref } from "@/lib/format";
import { GROUPS, MOVED_SERVICES } from "@/content/packages";

const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/about", label: "About", icon: "user" },
  {
    href: "/services",
    label: "Services",
    icon: "grid",
    menu: [
      { href: "/services", label: "All services", desc: "GP care, assessments and specialist services" },
      { href: "/book", label: "Book online", desc: "Pick a free time in a few taps" },
      {
        href: "/evening-weekend-gp-waterford",
        label: "Evening and weekend GP",
        desc: "After work and at weekends",
      },
      { href: "/prices", label: "Prices", desc: "Clear fees, no hidden costs" },
    ],
  },
  {
    href: "/packages",
    label: "Packages",
    icon: "plus",
    menu: GROUPS.map((g) => ({ href: `/packages#${g.key}`, label: g.name, desc: g.blurb })),
  },
  { href: "/prices", label: "Prices", icon: "tag" },
  { href: "/faqs", label: "FAQs", icon: "help" },
  { href: "/contact", label: "Contact", icon: "mail" },
];

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  // Open the connection to the stock-photo CDN early, so photos start downloading sooner.
  preconnect("https://images.pexels.com");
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
  const topServices = services
    .filter((s) => s.categorySlug !== "care" && s.categorySlug !== "packages" && !MOVED_SERVICES.has(s.slug))
    .slice(0, 7);

  return (
    <div className="sanct">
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
              <address>
                {location.addressLine1}
                <br />
                {location.addressLine2}
                {location.addressLine2 ? <br /> : null}
                {location.town} {location.eircode}
              </address>
            </div>
            <div>
              <b>Contact</b>
              <ul className="flist">
                {location.phones.map((p, i) => (
                  <li key={p}>
                    {location.phones.length > 1 ? (
                      <span className="flabel">{i === 0 ? "Main line" : "Alternative"} </span>
                    ) : null}
                    <a href={telHref(p)}>{p}</a>
                  </li>
                ))}
                <li>
                  <a href={`mailto:${location.email}`}>{location.email}</a>
                </li>
              </ul>
            </div>
            <div>
              <b>Services</b>
              <ul className="flist">
                {topServices.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/services/${s.slug}`}>{s.name}</Link>
                  </li>
                ))}
                <li>
                  <Link href="/packages">Health check packages</Link>
                </li>
                <li>
                  <Link href="/evening-weekend-gp-waterford">Evening and weekend GP</Link>
                </li>
              </ul>
            </div>
            <div>
              <b>Legal</b>
              <ul className="flist">
                <li>
                  <Link href="/privacy">Privacy</Link>
                </li>
                <li>
                  <Link href="/terms">Terms</Link>
                </li>
                <li>
                  <Link href="/cookies">Cookies</Link>
                </li>
                <li>
                  <Link href="/cancellation-policy">Cancellation policy</Link>
                </li>
                <li>
                  <Link href="/accessibility">Accessibility</Link>
                </li>
                <li>
                  <CookieSettingsLink />
                </li>
              </ul>
            </div>
          </div>
          {lead ? (
            <p className="fine">
              {lead.name}, {lead.title}.
              {lead.imcNumber ? ` Medical Council registration no. ${lead.imcNumber}.` : null}
            </p>
          ) : null}
          <p className="fine">
            <b style={{ color: "var(--ink)" }}>This service is not for emergencies.</b> In an emergency call
            112 or 999.
          </p>
          {/* .fbottom is a flex row: extra badges (e.g. a demo-data ribbon) can sit here. */}
          <div className="fbottom">
            <p className="small">
              © {new Date().getFullYear()} {location.name}
            </p>
            <Link className="staffin small" href="/admin/login" prefetch={false}>
              <Icon name="lock" size={14} /> Staff sign in
            </Link>
          </div>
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
      <Reveal />
      <Scroll3D />
      <WarmUp />
      <Analytics id={ga4Id()} />
      <JsonLd data={clinicJsonLd(location, hours, reviews)} />
    </div>
  );
}
