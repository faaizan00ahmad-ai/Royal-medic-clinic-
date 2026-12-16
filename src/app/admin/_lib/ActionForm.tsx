"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/errors";
import { keepFieldsOnSubmit } from "@/lib/formSubmit";

type Action = (prev: unknown, form: FormData) => Promise<ActionResult<string | null>>;

/**
 * Admin form wrapper: progressive server-action form with a toast (prototype copy
 * "Saved. The website now shows this.") and inline field errors.
 */
export function ActionForm({
  action,
  children,
  success = "Saved. The website now shows this.",
  className,
  confirm,
  resetOnSuccess,
  style,
}: {
  action: Action;
  children: React.ReactNode;
  success?: string;
  className?: string;
  confirm?: string;
  resetOnSuccess?: boolean;
  style?: React.CSSProperties;
}) {
  const [state, formAction, pending] = useActionState<ActionResult<string | null> | null, FormData>(
    action,
    null,
  );
  const [toast, setToast] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state) return;
    setToast(state.ok ? (typeof state.data === "string" ? state.data : success) : state.message);
    if (state.ok && resetOnSuccess) ref.current?.reset();
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [state, success, resetOnSuccess]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      style={style}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) return e.preventDefault();
        keepFieldsOnSubmit(formAction)(e);
      }}
      aria-busy={pending}
    >
      {children}
      {state && !state.ok && state.fields ? (
        <ul className="ferr" style={{ margin: "6px 0 0", paddingLeft: 18 }}>
          {Object.entries(state.fields).map(([k, v]) => (
            <li key={k}>
              {k}: {v}
            </li>
          ))}
        </ul>
      ) : null}
      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </form>
  );
}

export function Submit({
  children,
  className = "btn",
  disabled,
}: {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button className={className} type="submit" disabled={disabled}>
      {children}
    </button>
  );
}
