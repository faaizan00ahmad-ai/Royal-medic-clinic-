/**
 * Runs once when the server starts. In a production deployment the environment is
 * validated immediately (missing keys, weak or development secrets, dev-only flags),
 * so a misconfigured deployment fails to boot instead of failing on first use.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env, isProductionDeployment } = await import("@/server/infra/env");
  if (isProductionDeployment()) env();
  if (process.env.SENTRY_DSN) {
    const { initSentry } = await import("@/server/infra/sentry");
    await initSentry();
  }
}

/** Server errors in route handlers/pages: reported to Sentry (if configured) without request data. */
export async function onRequestError(err: unknown, request: { path: string }) {
  if (!process.env.SENTRY_DSN) return;
  const { reportToSentry } = await import("@/server/infra/sentry");
  const e = err as { name?: string; message?: string };
  // Path without query string (tokens never sent).
  reportToSentry("request.error", "error", { route: request.path.split("?")[0]?.replace(/\/appointment\/[^/]+/, "/appointment/[token]"), err: { error: e.name, message: e.message } });
}
