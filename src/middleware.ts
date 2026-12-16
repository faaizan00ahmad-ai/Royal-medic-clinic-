import { NextResponse, type NextRequest } from "next/server";

/**
 * CSP split by sensitivity (architecture.md §9.1):
 *  - /book, /appointment, /admin: per-request nonce + strict-dynamic, no third parties.
 *  - public pages: static policy allowing Google Analytics (after consent) and Maps.
 * Also a cheap admin gate (real auth is always checked server-side).
 */
const dev = process.env.NODE_ENV !== "production";
const supabase = (() => {
  try {
    return process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : "";
  } catch {
    return "";
  }
})();

function sensitiveCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase}`.trim(),
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "font-src 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

const PUBLIC_CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com https://maps.gstatic.com https://*.googleapis.com https://images.pexels.com ${supabase}`.trim(),
  `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com${dev ? " ws:" : ""}`,
  "frame-src https://www.google.com",
  "media-src 'self'",
  "font-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/** Public pages with nonces: GA (loaded by our own nonce'd script) is allowed via 'strict-dynamic'. */
function strictPublicCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com https://maps.gstatic.com https://*.googleapis.com https://images.pexels.com ${supabase}`.trim(),
    `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com${dev ? " ws:" : ""}`,
    "frame-src https://www.google.com",
    "media-src 'self'",
    "font-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-rm_session" : "rm_session";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const sensitive = /^\/(book|appointment|admin)(\/|$)/.test(pathname);

  if (
    pathname.startsWith("/admin") &&
    !/^\/admin\/(login|invite|reset)(\/|$)/.test(pathname) &&
    !req.cookies.get(SESSION_COOKIE)
  ) {
    const url = req.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // V-5: API responses get a locked-down CSP and no referrer (HSTS, nosniff, frame and
  // permissions headers come from next.config.ts for every path, including /api).
  if (pathname.startsWith("/api/")) {
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  }

  // D-15: with STRICT_PUBLIC_CSP=true public pages also get a per-request nonce and no
  // 'unsafe-inline' scripts (pages then render per request; data stays cached). Default: static
  // pages with the static policy below (no user input is reflected on these pages).
  if (!sensitive && process.env.STRICT_PUBLIC_CSP === "true") {
    const nonce = btoa(crypto.randomUUID());
    const csp = strictPublicCsp(nonce);
    const headers = new Headers(req.headers);
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("Content-Security-Policy", csp);
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    return res;
  }

  if (!sensitive) {
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", PUBLIC_CSP);
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    return res;
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = sensitiveCsp(nonce);
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  // same-origin: never sent to other sites (tokens stay private), but form POSTs keep a real Origin for Server Actions.
  res.headers.set("Referrer-Policy", "same-origin");
  return res;
}

export const config = {
  matcher: [{ source: "/((?!_next/static|_next/image|images/|art/|brand/|icon.svg|favicon.ico).*)" }],
};
