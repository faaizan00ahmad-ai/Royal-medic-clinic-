"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { linksAction, markPaidAction, statusAction } from "../actions";
import type { ActionResult } from "@/lib/errors";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState("");
  const run = (fn: () => Promise<ActionResult<string | null>>, ok: string) =>
    start(async () => {
      const r = await fn();
      setToast(r.ok ? (typeof r.data === "string" ? r.data : ok) : r.message);
      setTimeout(() => setToast(""), 4000);
      if (r.ok) router.refresh();
    });
  const el = toast ? (
    <div className="toast" role="status">
      {toast}
    </div>
  ) : null;
  return { run, pending, el };
}

export function StatusButtons({ id, status }: { id: string; status: string }) {
  const { run, pending, el } = useRun();
  return (
    <span className="actions">
      {status === "CONFIRMED" ? (
        <>
          <button
            className="btn sm"
            disabled={pending}
            onClick={() => run(() => statusAction(id, "CHECKED_IN"), "Checked in.")}
          >
            Check in
          </button>
          <button
            className="btn ghost sm"
            disabled={pending}
            onClick={() => run(() => statusAction(id, "NO_SHOW"), "Marked as no-show.")}
          >
            No-show
          </button>
        </>
      ) : null}
      {status === "CHECKED_IN" ? (
        <button
          className="btn sm"
          disabled={pending}
          onClick={() => run(() => statusAction(id, "COMPLETED"), "Completed.")}
        >
          Complete
        </button>
      ) : null}
      {status === "CHECKED_IN" || status === "NO_SHOW" ? (
        <button
          className="btn ghost sm"
          disabled={pending}
          onClick={() => run(() => statusAction(id, "CONFIRMED"), "Undone.")}
        >
          Undo
        </button>
      ) : null}
      {el}
    </span>
  );
}

export function MarkPaidButton({ id, compact }: { id: string; compact?: boolean }) {
  const { run, pending, el } = useRun();
  return (
    <span className="actions" style={compact ? { marginLeft: "auto" } : undefined}>
      <button
        className="btn ghost sm"
        disabled={pending}
        onClick={() => run(() => markPaidAction(id, "terminal"), "Marked paid.")}
      >
        {compact ? "Mark paid" : "Paid by card terminal"}
      </button>
      {!compact ? (
        <button
          className="btn ghost sm"
          disabled={pending}
          onClick={() => run(() => markPaidAction(id, "cash"), "Marked paid.")}
        >
          Paid cash
        </button>
      ) : null}
      {el}
    </span>
  );
}

export function LinksButtons({ id }: { id: string }) {
  const { run, pending, el } = useRun();
  return (
    <span className="actions">
      <button
        className="btn ghost sm"
        disabled={pending}
        onClick={() => run(() => linksAction(id, true), "Sent.")}
      >
        Resend confirmation (new link)
      </button>
      <button
        className="btn ghost sm"
        disabled={pending}
        onClick={() => run(() => linksAction(id, false), "Revoked.")}
      >
        Revoke links
      </button>
      {el}
    </span>
  );
}
