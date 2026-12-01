import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/site/Logo";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="shell" style={{ maxWidth: 720 }}>
      <div className="topbar">
        <Logo />
      </div>
      <main className="card ok-box">
        <h1>Page not found</h1>
        <p className="mut">The page you were looking for has moved or no longer exists.</p>
        <p className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" href="/">
            Home
          </Link>
          <Link className="btn ghost" href="/services">
            Services
          </Link>
          <Link className="btn ghost" href="/book">
            Book now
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
