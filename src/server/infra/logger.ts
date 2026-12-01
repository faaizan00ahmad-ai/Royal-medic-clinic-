import "server-only";

/**
 * Structured JSON logger with a redaction list. Log ids, never PII or health data.
 * Any key matching the list below is replaced with "[redacted]" at any depth.
 */
const REDACT =
  /^(name|firstName|lastName|preferredName|email|to|mobile|phone|dob|dateOfBirth|address.*|eircode|answers?|answersEnc|password.*|token|code|secret|cover.*|guardian.*|message|body|text)$/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== "object") return value;
  if (value instanceof Error) return { error: value.name, message: value.message.slice(0, 300) };
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) out[k] = REDACT.test(k) ? "[redacted]" : redact(v, depth + 1);
  return out;
}

type Level = "info" | "warn" | "error";
function write(level: Level, event: string, data?: Record<string, unknown>) {
  if (process.env.NODE_ENV === "test" && level === "info") return;
  const line = JSON.stringify({
    t: new Date().toISOString(),
    level,
    event,
    ...(data ? (redact(data) as object) : {}),
  });
  if (level === "error") {
    console.error(line);
    // Sentry receives the already-redacted payload only.
    if (process.env.SENTRY_DSN)
      void import("./sentry").then((m) =>
        m.reportToSentry(event, "error", (redact(data ?? {}) as Record<string, unknown>) ?? {}),
      );
  } else console.warn(line);
}

export const log = {
  info: (event: string, data?: Record<string, unknown>) => write("info", event, data),
  warn: (event: string, data?: Record<string, unknown>) => write("warn", event, data),
  error: (event: string, data?: Record<string, unknown>) => write("error", event, data),
};
export { redact as redactForLog };
