"use client";
import { useEffect } from "react";
import Link from "next/link";
import { Logo } from "@/components/site/Logo";

/** Calm page for unexpected server or render errors: a way to retry, and a human to call. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="sanct nf">
      <div className="topbar">
        <Logo />
      </div>
      <main className="nf-box">
        <p className="eyebrow">Something went wrong</p>
        <h1>
          Sorry, this page <em>did not load.</em>
        </h1>
        <p className="mut">
          Nothing you did caused this. Please try again. If you were booking, your appointment is only made
          once you see the confirmation page.
        </p>
        <p className="row nf-acts">
          <button type="button" className="btn" onClick={reset}>
            Try again
          </button>
          <a className="btn ghost" href="tel:+35351876531">
            Call 051 876531
          </a>
          <Link className="btn ghost" href="/">
            Home
          </Link>
        </p>
        {error.digest ? <p className="small mut">Reference: {error.digest}</p> : null}
        <p className="small mut">This website is not for emergencies. In an emergency call 112 or 999.</p>
      </main>
    </div>
  );
}
