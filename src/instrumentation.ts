/**
 * Runs once when the server starts. In a production deployment the environment is
 * validated immediately (missing keys, weak or development secrets, dev-only flags),
 * so a misconfigured deployment fails to boot instead of failing on first use.
 * Node-only modules are imported inside the NEXT_RUNTIME === "nodejs" branch so the
 * edge bundle never includes them.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { env, isProductionDeployment } = await import("@/server/infra/env");
    if (isProductionDeployment()) env();
    if (process.env.SENTRY_DSN) {
      const { initSentry } = await import("@/server/infra/sentry");
      await initSentry();
    }
  }
}

/** Server errors in route handlers/pages: reported to Sentry (if configured) without request data. */
export async function onRequestError(err: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SENTRY_DSN) {
    const { reportToSentry } = await import("@/server/infra/sentry");
    const e = err as { name?: string; message?: string };
    // Path without query string; manage tokens replaced (tokens are never sent).
    const route = request.path.split("?")[0]?.replace(/\/appointment\/[^/]+/, "/appointment/[token]");
    reportToSentry("request.error", "error", { route, err: { error: e.name, message: e.message } });
  }
}
