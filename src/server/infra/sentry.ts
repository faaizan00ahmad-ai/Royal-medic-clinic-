import "server-only";
// Uses the Web Crypto global (no node: imports) so instrumentation also bundles for the edge runtime.

/**
 * Minimal, dependency-free Sentry reporting behind SENTRY_DSN (use an EU-region DSN,
 * e.g. https://<key>@o<org>.ingest.de.sentry.io/<project>). Only the event name, error
 * type/message (already redacted by the logger) and route are sent: never request
 * bodies, cookies, headers, user data or health information.
 */
interface Dsn {
  url: string;
  key: string;
}
let dsn: Dsn | null | undefined;

function parseDsn(raw: string | undefined): Dsn | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const project = u.pathname.replace(/^\//, "");
    if (!u.username || !project) return null;
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

/** Remove email addresses and phone-like numbers from free text. */
export function scrub(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+/g, "[email]")
    .replace(/\+?\d[\d\s-]{5,}/g, "[number]")
    .slice(0, 300);
}

export async function initSentry() {
  dsn = parseDsn(process.env.SENTRY_DSN);
}

/** Fire-and-forget; never throws, never blocks a request. */
export function reportToSentry(event: string, level: "error" | "warning", detail: Record<string, unknown>) {
  dsn ??= parseDsn(process.env.SENTRY_DSN);
  if (!dsn) return;
  const id = globalThis.crypto.randomUUID().replace(/-/g, "");
  const err = detail.err as { error?: string; message?: string } | undefined;
  const body = {
    event_id: id,
    timestamp: Date.now() / 1000,
    level,
    platform: "node",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development",
    message: { formatted: event },
    exception: err
      ? { values: [{ type: err.error ?? "Error", value: scrub(String(err.message ?? "")) }] }
      : undefined,
    tags: { event, route: typeof detail.route === "string" ? detail.route : undefined },
  };
  const envelope = `${JSON.stringify({ event_id: id, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(body)}\n`;
  void fetch(dsn.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-sentry-envelope",
      "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=royal-medics/1.0`,
    },
    body: envelope,
  }).catch(() => undefined);
}
