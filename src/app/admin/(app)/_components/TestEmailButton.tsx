"use client";
import { useState, useTransition } from "react";
import { testEmailAction } from "../emails/actions";

/** Dashboard button for OWNER/ADMIN to verify the email set-up. */
export function TestEmailButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div>
      <button
        type="button"
        className="btn ghost sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await testEmailAction();
            setMsg(r.ok ? r.data : r.message);
          })
        }
      >
        {pending ? "Sending…" : "Send test email"}
      </button>
      {msg ? (
        <p className="small" role="status" style={{ margin: "6px 0 0" }}>
          {msg}
        </p>
      ) : null}
    </div>
  );
}
