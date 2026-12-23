import { afterEach, describe, expect, it } from "vitest";
import { env, resetEnvCache } from "@/server/infra/env";

const saved = { ...process.env };
const strong = "x".repeat(40);
function prod(extra: Record<string, string>) {
  // CI sets these job-wide for the e2e run; a real production config never has them.
  for (const k of ["DEV_SHOW_UNAPPROVED_QUESTIONNAIRES", "SEED_REQUIRE_2FA", "E2E", "DEMO_MODE"])
    delete process.env[k];
  Object.assign(process.env, {
    VERCEL_ENV: "production",
    APP_URL: "https://www.royalclinicmedics.ie",
    STRIPE_SECRET_KEY: "sk_live_x",
    STRIPE_WEBHOOK_SECRET: "whsec_x",
    SMTP_HOST: "smtp.gmail.com",
    SMTP_USER: "clinic@example.com",
    SMTP_PASS: "app-password",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_x",
    DATA_ENCRYPTION_KEYS: `k1:${Buffer.alloc(32, 7).toString("base64")}`,
    TOKEN_HMAC_SECRET: strong,
    MANAGE_TOKEN_SECRET: strong,
    SESSION_SECRET: strong,
    CRON_SECRET: strong,
    IP_HASH_SALT: strong,
    ...extra,
  });
  resetEnvCache();
}

afterEach(() => {
  for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
  Object.assign(process.env, saved);
  resetEnvCache();
});

describe("production environment guards", () => {
  it("accepts a complete production configuration", () => {
    prod({});
    expect(() => env()).not.toThrow();
  });
  it("refuses demo mode (fake payments, no emails, relaxed sign-in)", () => {
    prod({ DEMO_MODE: "true", DEMO_SKIP_2FA: "true" });
    expect(() => env()).toThrow(/DEMO_MODE/);
  });
  it("refuses DEV_SKIP_2FA and DEV_ALLOW_WEAK_PASSWORDS", () => {
    prod({ DEV_SKIP_2FA: "true" });
    expect(() => env()).toThrow(/DEV_SKIP_2FA/);
    delete process.env.DEV_SKIP_2FA;
    prod({ DEV_ALLOW_WEAK_PASSWORDS: "true" });
    expect(() => env()).toThrow(/DEV_ALLOW_WEAK_PASSWORDS/);
  });
  it("refuses a short seed password, dev encryption keys and weak secrets", () => {
    prod({ SEED_OWNER_PASSWORD: "edu" });
    expect(() => env()).toThrow(/SEED_OWNER_PASSWORD/);
    delete process.env.SEED_OWNER_PASSWORD;
    prod({ DATA_ENCRYPTION_KEYS: `dev1:${Buffer.alloc(32, 1).toString("base64")}` });
    expect(() => env()).toThrow(/development or placeholder key/);
    prod({ DATA_ENCRYPTION_KEYS: `k1:${Buffer.alloc(32, 7).toString("base64")}`, SESSION_SECRET: "short" });
    expect(() => env()).toThrow(/SESSION_SECRET/);
  });
  it("requires an email provider and all-or-nothing SMTP settings", () => {
    prod({ SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "" });
    expect(() => env()).toThrow(/email provider/);
    prod({ SMTP_PASS: "" });
    expect(() => env()).toThrow(/all-or-nothing/);
    prod({ SMTP_HOST: "", SMTP_USER: "", SMTP_PASS: "", EMAIL_LOG_ONLY: "true" });
    expect(() => env()).not.toThrow();
  });
  it("accepts the free Vercel + Neon stack: Blob storage and no Stripe (pay at the clinic)", () => {
    prod({ SUPABASE_URL: "", SUPABASE_SECRET_KEY: "", STRIPE_SECRET_KEY: "", STRIPE_WEBHOOK_SECRET: "" });
    expect(() => env()).toThrow(/file storage/);
    prod({
      SUPABASE_URL: "",
      SUPABASE_SECRET_KEY: "",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
      BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_x",
    });
    expect(() => env()).not.toThrow();
  });
  it("refuses half a Stripe configuration", () => {
    prod({ STRIPE_WEBHOOK_SECRET: "" });
    expect(() => env()).toThrow(/STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET/);
  });
});

import { isProductionDeployment } from "@/server/infra/env";
import { scrub } from "@/server/infra/sentry";

describe("production detection and test-only flags (M1, M7)", () => {
  it("treats NODE_ENV=production on any real host as production, but not a localhost e2e build", () => {
    Object.assign(process.env, { NODE_ENV: "production", APP_URL: "https://clinic.example.ie" });
    delete process.env.VERCEL_ENV;
    expect(isProductionDeployment()).toBe(true);
    process.env.APP_URL = "http://localhost:3100";
    expect(isProductionDeployment()).toBe(false);
    process.env.VERCEL_ENV = "production";
    expect(isProductionDeployment()).toBe(true);
  });
  it("refuses E2E=true in production", () => {
    prod({ E2E: "true" });
    expect(() => env()).toThrow(/E2E/);
  });
});

describe("Sentry scrubbing (M4)", () => {
  it("removes emails and phone numbers", () => {
    expect(scrub("failed for aoife@example.ie on +353 86 123 4567")).toBe("failed for [email] on [number]");
  });
});
