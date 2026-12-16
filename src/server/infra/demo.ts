/**
 * CLIENT DEMO MODE. Local walk-throughs only on main: env() refuses DEMO_MODE on a production
 * deployment. The hosted client demo is built from the demo branch.
 *
 * DEMO_MODE=true runs the whole site with no external services:
 * - an embedded PGlite database inside the server process (migrated + seeded on start),
 * - uploads on local/temporary disk instead of Supabase Storage,
 * - mock payments (no Stripe) and console-only email (stored in Admin → Emails, never sent).
 * Data lives as long as the server instance (a Vercel cold start resets it).
 */
export const isDemo = (): boolean => process.env.DEMO_MODE === "true" || process.env.DEMO_MODE === "1";

/** DEMO_SKIP_2FA=true lets the demo admin sign in without an authenticator app (demo only). */
export const demoSkip2fa = (): boolean => isDemo() && process.env.DEMO_SKIP_2FA === "true";

/** Demo admin login. Override with DEMO_ADMIN_* env vars; defaults are documented in DEMO.md. */
export const DEMO_ADMIN = {
  email: (process.env.DEMO_ADMIN_EMAIL || "demo-admin@example.test").toLowerCase(),
  username: (process.env.DEMO_ADMIN_USERNAME || "admin").toLowerCase(),
  password: process.env.DEMO_ADMIN_PASSWORD || "edu",
  name: "Dr Khalid Siddig",
};

/** Public URL in demo mode: APP_URL, else the Vercel production/deployment URL. */
export function demoAppUrl(): string | undefined {
  if (process.env.APP_URL) return process.env.APP_URL;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return host ? `https://${host}` : undefined;
}
