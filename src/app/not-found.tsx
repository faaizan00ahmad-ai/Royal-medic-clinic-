import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/site/Logo";
import { getLocation } from "@/server/domain/content";
import { telHref } from "@/lib/format";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default async function NotFound() {
  const phone = (await getLocation().catch(() => null))?.phones[0] ?? "";
  return (
    <div className="shell" style={{ maxWidth: 720 }}>
      <div className="topbar">
        <Logo />
      </div>
      <main className="card ok-box">
        <h1>Page not found</h1>
        <p className="mut">The page you were looking for has moved or no longer exists.</p>
        <p className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" href="/book">
            Book an appointment
          </Link>
          <Link className="btn ghost" href="/services">
            Services
          </Link>
          {phone ? (
            <a className="btn ghost" href={telHref(phone)}>
              Call {phone}
            </a>
          ) : null}
          <Link className="btn ghost" href="/">
            Home
          </Link>
          <Link className="btn ghost" href="/contact">
            Contact us
          </Link>
        </p>
        <p className="small mut">This website is not for emergencies. In an emergency call 112 or 999.</p>
      </main>
    </div>
  );
}
