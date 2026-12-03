import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Email provider selection: RESEND_API_KEY -> "resend"; else SMTP_HOST -> "smtp"
 * (e.g. Gmail with an App Password); else "console" (dev: stored in MessageLog only).
 */
export type EmailProviderName = "resend" | "smtp" | "console";

export interface ProviderEnv {
  RESEND_API_KEY?: string;
  SMTP_HOST?: string;
  NODE_ENV?: string;
  /** CLIENT DEMO: DEMO_MODE=true forces the console provider (nothing is ever sent). */
  DEMO_MODE?: string;
}

const demo = (e: ProviderEnv) => e.DEMO_MODE === "true" || e.DEMO_MODE === "1";

export function selectEmailProvider(e: ProviderEnv): EmailProviderName {
  if (demo(e)) return "console";
  if (e.RESEND_API_KEY) return "resend";
  if (e.SMTP_HOST) return "smtp";
  return "console";
}

/**
 * Dev-only on-screen shortcuts (OTP code, invite links): only when no real email is
 * sent (console provider) and never in production.
 */
export function devEmailShortcutsEnabled(e: ProviderEnv & { VERCEL_ENV?: string }): boolean {
  if (demo(e)) return true; // demo: show codes/links on screen, since no email is sent
  return selectEmailProvider(e) === "console" && e.NODE_ENV !== "production" && e.VERCEL_ENV !== "production";
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

let transporter: Transporter | undefined;
let verified: Promise<void> | undefined;

/** Pooled SMTP transport, verified lazily on first use. Credentials never reach logs. */
export async function smtpTransport(cfg: SmtpConfig): Promise<Transporter> {
  transporter ??= nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    pool: true,
    maxConnections: 2, // Gmail: keep concurrency low
    maxMessages: 50,
    rateDelta: 1000,
    rateLimit: 3, // at most 3 messages per second
  });
  verified ??= transporter.verify().then(
    () => undefined,
    (err: unknown) => {
      verified = undefined; // retry verification on the next attempt
      throw new Error(describeSmtpError(err));
    },
  );
  await verified;
  return transporter;
}

/** Short, credential-free error text for MessageLog.error. */
export function describeSmtpError(err: unknown): string {
  const e = err as { code?: string; responseCode?: number; message?: string };
  if (e.code === "EAUTH" || e.responseCode === 535)
    return "SMTP authentication failed: check SMTP_USER and SMTP_PASS (for Gmail use a Google App Password, not your normal password).";
  if (e.code === "ECONNECTION" || e.code === "ETIMEDOUT" || e.code === "ESOCKET")
    return `SMTP connection failed (${e.code}): check SMTP_HOST, SMTP_PORT and SMTP_SECURE.`;
  return `SMTP error${e.code ? ` (${e.code})` : ""}: ${(e.message ?? "unknown").replace(/[^\s]+@[^\s]+/g, "[address]").slice(0, 200)}`;
}
