import type { NextConfig } from "next";
import { PEXELS_SOURCE_QUERY, PHOTO_IDS } from "./src/lib/photo-ids";
import { OLD_PACKAGE_REDIRECTS } from "./src/content/packages";

// Security headers that apply to every route. The CSP is set per request in
// middleware.ts (nonce-based on sensitive routes, static policy on public pages).
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.stripe.com")',
  },
];

const appHost = (() => {
  try {
    return new URL(process.env.APP_URL ?? "http://localhost:3000").host;
  } catch {
    return "localhost:3000";
  }
})();

const supabaseHost = (() => {
  try {
    return process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).hostname : undefined;
  } catch {
    return undefined;
  }
})();

const nextConfig: NextConfig = {
  // NEXT_DIST_DIR lets a production build run while the dev server holds .next (local only).
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-socket", "sharp"],
  // CLIENT DEMO: the embedded database reads the migrations and seed data at runtime.
  outputFileTracingIncludes: {
    "/**": ["./prisma/migrations/**/*.sql", "./prisma/seed/data/*.json"],
  },
  experimental: {
    serverActions: { allowedOrigins: [appHost], bodySizeLimit: "1mb" },
    authInterrupts: true,
    // Local PGlite serves one query at a time: build with fewer workers when BUILD_CPUS is set.
    ...(process.env.BUILD_CPUS
      ? { cpus: Number(process.env.BUILD_CPUS), staticGenerationMaxConcurrency: 2 }
      : {}),
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      // Demo stock photos (until the clinic's own shoot), resized and converted by the optimiser.
      // Only the site's own photos, at the one source size pxImg asks for: the optimiser is not an
      // open proxy for the whole Pexels catalogue (which would use up the image allowance).
      ...Object.values(PHOTO_IDS).map((id) => ({
        protocol: "https" as const,
        hostname: "images.pexels.com",
        pathname: `/photos/${id}/pexels-photo-${id}.jpeg`,
        search: PEXELS_SOURCE_QUERY,
      })),
      ...(supabaseHost ? [{ protocol: "https" as const, hostname: supabaseHost }] : []),
    ],
    // Optimised photos change rarely: keep them in Vercel's cache for 30 days.
    minimumCacheTTL: 2_592_000,
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/(book|appointment|admin)/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
  async rewrites() {
    // RFC 9116 location; served by src/app/security.txt (dot folders are outside the type check).
    return [{ source: "/.well-known/security.txt", destination: "/security.txt" }];
  },
  async redirects() {
    // Old-site routes (the current site is an SPA; mainly hash routes) and friendly aliases.
    // D-10: old site (single-page app at royalclinicmedics.ie) and common legacy paths -> new pages.
    // Hash routes (/#services) never reach the server; the home page covers them.
    const old: [string, string][] = [
      ["/index.html", "/"],
      ["/home", "/"],
      ["/about-us", "/about"],
      ["/our-story", "/about"],
      ["/team", "/about"],
      ["/our-team", "/about"],
      ["/doctor", "/about"],
      ["/our-services", "/services"],
      ["/service", "/services"],
      ["/pricing", "/prices"],
      ["/price-list", "/prices"],
      ["/fees", "/prices"],
      ["/faq", "/faqs"],
      ["/contact-us", "/contact"],
      ["/location", "/contact"],
      ["/booking", "/book"],
      ["/book-appointment", "/book"],
      ["/book-online", "/book"],
      ["/appointments", "/book"],
      ["/privacy-policy", "/privacy"],
      ["/terms-and-conditions", "/terms"],
      ["/terms-of-use", "/terms"],
      ["/cookie-policy", "/cookies"],
      ["/services/blood-collection", "/services/blood-tests"],
      // Retired package services: a server redirect, so their old prices never reach a page or a link preview.
      ...Object.entries(OLD_PACKAGE_REDIRECTS).map(([slug, to]): [string, string] => [
        `/services/${slug}`,
        to,
      ]),
    ];
    return [
      ...old.map(([source, destination]) => ({ source, destination, permanent: true })),
      { source: "/doctors", destination: "/about", permanent: true },
      { source: "/evening-gp", destination: "/evening-weekend-gp-dublin", permanent: true },
      {
        source: "/evening-weekend-gp-waterford",
        destination: "/evening-weekend-gp-dublin",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
