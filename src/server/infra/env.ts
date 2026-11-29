import "server-only";
import { z } from "zod";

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
  DATABASE_URL: z.string().min(1).default("postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable"),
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
});

export type Env = z.infer<typeof Schema>;
let cached: Env | undefined;

const blank = (v: string | undefined) => (v && v.trim() !== "" ? v : undefined);

export function env(): Env {
  if (cached) return cached;
  const raw = Object.fromEntries(Object.entries(process.env).map(([k, v]) => [k, blank(v)]));
  const parsed = Schema.safeParse(raw);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${names}`);
  }
  const e = parsed.data;
  if (e.VERCEL_ENV === "production") {
    const missing = (
      ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY"] as const
    ).filter((k) => !e[k]);
    if (missing.length) throw new Error(`Production requires: ${missing.join(", ")}`);
    for (const k of ["TOKEN_HMAC_SECRET", "MANAGE_TOKEN_SECRET", "SESSION_SECRET", "CRON_SECRET", "IP_HASH_SALT"] as const)
      if (e[k].length < 32 || /REPLACE|test-/i.test(e[k])) throw new Error(`${k} must be a real secret of at least 32 characters in production`);
    // Dev keys (generated into .env.local with "dev" key ids) or placeholders must never protect real data.
    const keyIds = e.DATA_ENCRYPTION_KEYS.split(",").map((p) => p.trim().split(":")[0] ?? "");
    if (/REPLACE/.test(e.DATA_ENCRYPTION_KEYS) || keyIds.some((id) => id.startsWith("dev")))
      throw new Error("DATA_ENCRYPTION_KEYS is a development or placeholder key; generate production keys (ids must not start with 'dev')");
    if (!e.APP_URL.startsWith("https://")) throw new Error("APP_URL must be https in production");
    if (e.DEV_SHOW_UNAPPROVED_QUESTIONNAIRES === "true") throw new Error("DEV_SHOW_UNAPPROVED_QUESTIONNAIRES is not allowed in production");
  }
  cached = e;
  return e;
}

export const isProd = () => env().VERCEL_ENV === "production";
export const flag = (v: string | undefined) => v === "true" || v === "1";
export const paymentsMocked = () => !env().STRIPE_SECRET_KEY;
