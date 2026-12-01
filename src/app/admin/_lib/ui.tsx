import { formatEuro } from "@/lib/format";

const ST: Record<string, [string, string]> = {
  PENDING_PAYMENT: ["Awaiting payment", "new"],
  CONFIRMED: ["Confirmed", "conf"],
  CHECKED_IN: ["Checked in", "in"],
  COMPLETED: ["Completed", "done"],
  NO_SHOW: ["No-show", "x"],
  CANCELLED: ["Cancelled", "x"],
  HELD: ["Held", "done"],
  EXPIRED: ["Expired", "done"],
};

export function StatusBadge({ status }: { status: string }) {
  const [l, c] = ST[status] ?? [status, "done"];
  return <span className={`st ${c}`}>{l}</span>;
}

export function PayPill({ status, priceCents }: { status: string; priceCents: number }) {
  const map: Record<string, [string, string]> = {
    PAID: ["Paid", "ok"],
    UNPAID: [
      priceCents > 0 ? `To collect ${formatEuro(priceCents)}` : "No charge",
      priceCents > 0 ? "warn" : "grey",
    ],
    PENDING: ["Payment pending", "warn"],
    NOT_REQUIRED: ["No charge", "grey"],
    REFUNDED: ["Refunded", "grey"],
    PARTIALLY_REFUNDED: ["Part refunded", "grey"],
  };
  const [l, c] = map[status] ?? [status, "grey"];
  return <span className={`pill ${c}`}>{l}</span>;
}

export function AdminHead({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="adminhead">
      <div>
        <h1>{title}</h1>
        {intro ? (
          <p className="mut" style={{ margin: "4px 0 0" }}>
            {intro}
          </p>
        ) : null}
      </div>
      {children ? <div className="actions">{children}</div> : null}
    </div>
  );
}

/** Tiny SVG bar chart for the dashboard (no chart library). */
export function WeekChart({ counts, labels }: { counts: number[]; labels: string[] }) {
  const max = Math.max(1, ...counts);
  const w = 320;
  const h = 140;
  const bw = w / counts.length;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${w} ${h + 22}`}
      role="img"
      aria-label={`Appointments per day: ${labels.map((l, i) => `${l} ${counts[i]}`).join(", ")}`}
    >
      {counts.map((c, i) => {
        const bh = Math.round((c / max) * (h - 18));
        return (
          <g key={i}>
            <rect
              x={i * bw + 8}
              y={h - bh}
              width={bw - 16}
              height={Math.max(bh, 2)}
              rx={8}
              fill={c ? "#17335b" : "#dfe3ea"}
            />
            <text x={i * bw + bw / 2} y={h - bh - 4} textAnchor="middle" fontSize="11" fill="#6b7686">
              {c || ""}
            </text>
            <text x={i * bw + bw / 2} y={h + 16} textAnchor="middle" fontSize="11" fill="#6b7686">
              {labels[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
