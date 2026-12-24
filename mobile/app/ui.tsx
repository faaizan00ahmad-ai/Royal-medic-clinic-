import { useEffect, type ReactNode } from "react";
import { Browser } from "@capacitor/browser";
import { SITE } from "./api";

/** Open a web page (manage booking, privacy, payment) in the in-app browser tab. */
export async function openWeb(url: string) {
  const full = url.startsWith("http") ? url : SITE + url;
  try {
    await Browser.open({ url: full, toolbarColor: "#17335b" });
  } catch {
    window.open(full, "_blank");
  }
}

/** tel:, mailto: and maps links open in the phone's own apps. */
export function openExternal(href: string) {
  window.location.href = href;
}

const P: Record<string, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  grid: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  cal: (
    <>
      <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
      <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  phone: <path d="M5 3h3.5l1.8 4.6-2.3 1.4a12 12 0 0 0 7 7l1.4-2.3L21 15.5V19a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z" />,
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 2" />
    </>
  ),
  back: <path d="M15 5 8 12l7 7" />,
  next: <path d="m9 5 7 7-7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 10v4.5M12 17.5v.01" />
    </>
  ),
  heart: <path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.2 4 4 7.3 4c2 0 3.4 1.1 4.7 2.8C13.3 5.1 14.7 4 16.7 4 20 4 22.4 7.2 21.2 10.7 19.5 15.4 12 20 12 20z" />,
  steth: (
    <>
      <path d="M6 3v5a5 5 0 0 0 10 0V3" />
      <path d="M11 13v2.5a4.5 4.5 0 0 0 9 0V13" />
      <circle cx="20" cy="11" r="2" />
    </>
  ),
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  doc: (
    <>
      <path d="M6 2.5h8l5 5V21a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 21z" />
      <path d="M14 2.5V8h5M9 13h6M9 17h6" />
    </>
  ),
  drop: <path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z" />,
  car: (
    <>
      <path d="M5 16V11l2-5h10l2 5v5" />
      <path d="M3 16h18v3H3zM6.5 19v2M17.5 19v2M5 11h14" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  shield: <path d="M12 2.5 20 5v6.5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V5z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.01" />
    </>
  ),
  ext: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 22, stroke = 1.8 }: { name: string; size?: number; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {P[name] ?? P.info}
    </svg>
  );
}

/** The clinic's shield. */
export function Shield({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" aria-hidden="true">
      <defs>
        <clipPath id="rmc">
          <path d="M50 9 L85 17 V60 C85 83 68 98 50 108 C32 98 15 83 15 60 V17 Z" />
        </clipPath>
      </defs>
      <path d="M50 3 L91 13 V61 C91 87 71 105 50 116 C29 105 9 87 9 61 V13 Z" fill="#a9abb0" />
      <g clipPath="url(#rmc)">
        <rect width="100" height="120" fill="#17335b" />
        <path d="M0 66 Q50 58 100 66 V120 H0Z" fill="#9b1c2b" />
      </g>
      <path
        d="M21 46 H35 L39 38 L44 56 L49 31 L53 46 H61"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A screen's top bar: back (optional), title, and an optional action on the right. */
export function TopBar({
  title,
  onBack,
  right,
  sub,
}: {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <header className="topbar">
      <div className="topbar-row">
        {onBack ? (
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="back" />
          </button>
        ) : (
          <span className="icon-spacer" />
        )}
        <h1>{title}</h1>
        {right ?? <span className="icon-spacer" />}
      </div>
      {sub}
    </header>
  );
}

/** A bottom sheet over the current screen. */
export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-wrap" role="dialog" aria-modal="true" aria-label={label}>
      <button className="sheet-scrim" aria-label="Close" onClick={onClose} />
      <div className="sheet">
        <div className="sheet-grab" />
        {children}
      </div>
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "danger" | "ok"; children: ReactNode }) {
  return (
    <div className={`notice ${tone}`} role={tone === "danger" || tone === "warn" ? "alert" : undefined}>
      <Icon name={tone === "ok" ? "check" : tone === "info" ? "info" : "alert"} size={20} />
      <div>{children}</div>
    </div>
  );
}

/** Icon for a service category (by its slug). */
export function categoryIcon(slug: string | null | undefined): IconName {
  const s = slug ?? "";
  if (/urgent|injur/.test(s)) return "bolt";
  if (/heart|cardio/.test(s)) return "heart";
  if (/blood|lab|test/.test(s)) return "drop";
  if (/cert|medical|driv|form/.test(s)) return "doc";
  return "steth";
}
