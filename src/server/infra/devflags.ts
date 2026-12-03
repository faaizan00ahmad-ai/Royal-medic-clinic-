import "server-only";
import { demoSkip2fa } from "./demo";

/**
 * Local-development conveniences. Honoured ONLY outside production; env.ts refuses to
 * boot in production if either flag is set.
 */
const notProd = () => process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production";

/** Skip staff 2-step verification (DEV_SKIP_2FA=true; CLIENT DEMO: DEMO_SKIP_2FA=true with DEMO_MODE=true). */
export const devSkip2fa = () => (notProd() && process.env.DEV_SKIP_2FA === "true") || demoSkip2fa();
/** Allow short/weak staff passwords (DEV_ALLOW_WEAK_PASSWORDS=true). */
export const devAllowWeakPasswords = () => notProd() && process.env.DEV_ALLOW_WEAK_PASSWORDS === "true";
export const devRelaxedSecurity = () => devSkip2fa() || devAllowWeakPasswords();
