import type { NextConfig } from "next";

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
  serverExternalPackages: ["@electric-sql/pglite", "sharp"],
  experimental: {
    serverActions: { allowedOrigins: [appHost], bodySizeLimit: "1mb" },
    authInterrupts: true,
    // Local PGlite serves one query at a time: build with fewer workers when BUILD_CPUS is set.
    ...(process.env.BUILD_CPUS ? { cpus: Number(process.env.BUILD_CPUS), staticGenerationMaxConcurrency: 2 } : {}),
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost }] : [],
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
  async redirects() {
    // Old-site routes (the current site is an SPA; mainly hash routes) and friendly aliases.
    return [
      { source: "/doctors", destination: "/about", permanent: true },
      { source: "/services/phone-consultation", destination: "/services/gp-consultation", permanent: true },
      { source: "/evening-gp", destination: "/evening-weekend-gp-waterford", permanent: true },
    ];
  },
};

export default nextConfig;
