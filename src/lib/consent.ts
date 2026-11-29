/** Cookie consent state shared by the banner, analytics loader and map (client side). */
export const CONSENT_COOKIE = "rm_consent";
export const CONSENT_VERSION = "2026-11-29";
export const CONSENT_EVENT = "rm-consent-change";
export const OPEN_CONSENT_EVENT = "rm-consent-open";

export interface ConsentState {
  id: string;
  v: string;
  analytics: boolean;
  maps: boolean;
}

export function readConsent(): ConsentState | null {
  if (typeof document === "undefined") return null;
  const raw = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${CONSENT_COOKIE}=`))
    ?.slice(CONSENT_COOKIE.length + 1);
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as Partial<ConsentState>;
    if (v.v !== CONSENT_VERSION || typeof v.id !== "string") return null;
    return { id: v.id, v: v.v, analytics: v.analytics === true, maps: v.maps === true };
  } catch {
    return null;
  }
}

export function writeConsent(choice: { analytics: boolean; maps: boolean }): ConsentState {
  const prev = readConsent();
  const state: ConsentState = {
    id: prev?.id ?? (crypto.randomUUID?.() ?? String(Math.random()).slice(2)),
    v: CONSENT_VERSION,
    ...choice,
  };
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(state))}; Max-Age=${60 * 60 * 24 * 182}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: state }));
  void fetch("/api/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
    keepalive: true,
  }).catch(() => undefined);
  return state;
}
