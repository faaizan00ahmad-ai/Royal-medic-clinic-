import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { demoAppUrl, isDemo } from "./demo";

/**
 * Environment validated once at first use. In production, payment, email and storage
 * keys plus strong secrets are mandatory (architecture.md §12). Locally everything
 * optional falls back to mock/console/disk.
 */
const secret = (min: number) => z.string().min(min, `must be at least ${min} characters`);

const Schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  VERCEL_ENV: z.string().optional(),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable"),
  DEV_INLINE_JOBS: z.string().optional(),
  DEV_SHOW_UNAPPROVED_QUESTIONNAIRES: z.string().optional(),
  E2E: z.string().optional(),
  DATA_ENCRYPTION_KEYS: z.string().min(1),
  TOKEN_HMAC_SECRET: secret(16),
  MANAGE_TOKEN_SECRET: secret(16),
  SESSION_SECRET: secret(16),
  IP_HASH_SALT: secret(8),
  CRON_SECRET: secret(8),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default("Royal Medics <bookings@mail.royalclinicmedics.ie>"),
  CLINIC_NOTIFY_EMAIL: z.string().default("info@royalclinicmedics.ie"),
  SUPABASE_URL: z.string().url().optional(),
  /** Server-only Supabase secret key (Storage). Never exposed to the browser. */
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_PUBLIC_BUCKET: z.string().default("media"),
  SUPABASE_PRIVATE_BUCKET: z.string().default("patient-uploads"),
  GOOGLE_MAPS_EMBED_KEY: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  GOOGLE_PLACE_ID: z.string().optional(),
  NEXT_PUBLIC_GA4_ID: z.string().optional(),
  /** CLIENT DEMO BRANCH: embedded database, mock payments, console email (see DEMO.md). */
  DEMO_MODE: z.string().optional(),
  DEMO_SKIP_2FA: z.string().optional(),
  /**
   * Two-route booking: registered patients book in Pippo (synced to Socrates), new patients
   * and private services book on this site. "both" shows a chooser, "web" or "pippo" only one.
   */
  // "web" until the clinic decides how the Pippo and website diaries share doctor time.
  BOOKING_ROUTES: z.enum(["both", "web", "pippo"]).default("web"),
  PIPPO_BOOKING_URL: z.string().url().default("https://app.pippo.ie/login"),
  PIPPO_IOS_URL: z.string().url().default("https://apps.apple.com/ie/app/pippo/id6443560803"),
  PIPPO_ANDROID_URL: z.string().url().default("https://play.google.com/store/apps/details?id=com.cwh.pippo"),
});

export type Env = z.infer<typeof Schema>;
let cached: Env | undefined;

/**
 * A real production deployment: VERCEL_ENV=production, or NODE_ENV=production on any host
 * unless APP_URL points at localhost (a local `next start` used for e2e tests).
 */
export function isProductionDeployment(): boolean {
  if (process.env.VERCEL_ENV === "production") return true;
  if (process.env.NODE_ENV !== "production") return false;
  try {
    const host = new URL(process.env.APP_URL ?? "").hostname;
    return !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  } catch {
    return true;
  }
}

/** Tests only: forget the parsed environment so changes to process.env apply. */
export function resetEnvCache() {
  cached = undefined;
}

const blank = (v: string | undefined) => (v && v.trim() !== "" ? v : undefined);

export function env(): Env {
  if (cached) return cached;
  const raw: Record<string, string | undefined> = Object.fromEntries(
    Object.entries(process.env).map(([k, v]) => [k, blank(v)]),
  );
  // Demo mode fakes payments, email and storage and relaxes sign-in: never on a real deployment.
  // The hosted client demo is built from the demo branch, which keeps its own copy of this check.
  if (isDemo() && isProductionDeployment())
    throw new Error("DEMO_MODE must not be set on a production deployment");
  if (isDemo()) applyDemoEnv(raw);
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${names}`);
  }
  const e = parsed.data;
  const smtpSet = [e.SMTP_HOST, e.SMTP_USER, e.SMTP_PASS].filter(Boolean).length;
  if (smtpSet > 0 && smtpSet < 3)
    throw new Error(
      "SMTP settings are all-or-nothing: set SMTP_HOST, SMTP_USER and SMTP_PASS (and SMTP_PORT/SMTP_SECURE), or none of them.",
    );
  if (isProductionDeployment() && !isDemo()) {
    // Free stack (Vercel + Neon): Stripe is optional (without it patients pay at the clinic), and
    // patient uploads may use Vercel Blob instead of Supabase Storage. Stripe keys come as a pair.
    if (!!e.STRIPE_SECRET_KEY !== !!e.STRIPE_WEBHOOK_SECRET)
      throw new Error("Production requires both STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, or neither");
    const supabase = !!(e.SUPABASE_URL && e.SUPABASE_SECRET_KEY);
    if (!supabase && !process.env.BLOB_READ_WRITE_TOKEN?.trim())
      throw new Error(
        "Production requires file storage: SUPABASE_URL and SUPABASE_SECRET_KEY, or a Vercel Blob store (BLOB_READ_WRITE_TOKEN)",
      );
    if (!e.RESEND_API_KEY && !e.SMTP_HOST && process.env.EMAIL_LOG_ONLY !== "true")
      throw new Error(
        "Production requires an email provider: RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS (or EMAIL_LOG_ONLY=true before launch: emails are kept in Admin → Emails and not sent)",
      );
  }
  if (isProductionDeployment()) {
    for (const k of [
      "TOKEN_HMAC_SECRET",
      "MANAGE_TOKEN_SECRET",
      "SESSION_SECRET",
      "CRON_SECRET",
      "IP_HASH_SALT",
    ] as const)
      if (e[k].length < 32 || /REPLACE|test-/i.test(e[k]))
        throw new Error(`${k} must be a real secret of at least 32 characters in production`);
    // Dev keys (generated into .env.local with "dev" key ids) or placeholders must never protect real data.
    const keyIds = e.DATA_ENCRYPTION_KEYS.split(",").map((p) => p.trim().split(":")[0] ?? "");
    if (/REPLACE/.test(e.DATA_ENCRYPTION_KEYS) || keyIds.some((id) => id.startsWith("dev")))
      throw new Error(
        "DATA_ENCRYPTION_KEYS is a development or placeholder key; generate production keys (ids must not start with 'dev')",
      );
    if (!e.APP_URL.startsWith("https://")) throw new Error("APP_URL must be https in production");
    for (const k of ["DEV_SKIP_2FA", "DEV_ALLOW_WEAK_PASSWORDS", "E2E"] as const)
      if (process.env[k])
        throw new Error(`${k} is a development-only flag and must not be set in production`);
    if (process.env.SEED_OWNER_PASSWORD && process.env.SEED_OWNER_PASSWORD.length < 12)
      throw new Error("SEED_OWNER_PASSWORD must be at least 12 characters in production");
    if (e.DEV_SHOW_UNAPPROVED_QUESTIONNAIRES === "true" && !isDemo())
      throw new Error("DEV_SHOW_UNAPPROVED_QUESTIONNAIRES is not allowed in production");
  }
  cached = e;
  return e;
}

/**
 * CLIENT DEMO: no external services. Payment, email and storage keys are ignored (mock
 * payments, console email, local/temporary disk), APP_URL falls back to the Vercel URL, and
 * during `next build` only, missing secrets get throwaway values so the build needs none.
 * At runtime on Vercel the real (generated) secrets from DEMO.md are still required.
 */
function applyDemoEnv(raw: Record<string, string | undefined>) {
  for (const k of [
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "RESEND_API_KEY",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASS",
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
  ])
    raw[k] = undefined;
  raw.APP_URL ??= demoAppUrl();
  if (process.env.NEXT_PHASE === "phase-production-build") {
    const r = () => randomBytes(32).toString("base64url");
    raw.DATA_ENCRYPTION_KEYS ??= `build1:${randomBytes(32).toString("base64")}`;
    for (const k of [
      "TOKEN_HMAC_SECRET",
      "MANAGE_TOKEN_SECRET",
      "SESSION_SECRET",
      "IP_HASH_SALT",
      "CRON_SECRET",
    ])
      raw[k] ??= r();
  }
}

export const isProd = () => isProductionDeployment();
export const flag = (v: string | undefined) => v === "true" || v === "1";
export const paymentsMocked = () => !env().STRIPE_SECRET_KEY;
