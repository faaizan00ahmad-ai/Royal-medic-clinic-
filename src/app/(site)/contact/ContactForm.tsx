"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { sendEnquiry } from "./actions";
import { track } from "@/components/site/Analytics";
import { keepFieldsOnSubmit } from "@/lib/formSubmit";

export function ContactForm({ defaultMessage = "" }: { defaultMessage?: string }) {
  const [state, action, pending] = useActionState(sendEnquiry, null);
  const [startedAt] = useState(() => Date.now());
  const err = (k: string) => (state && !state.ok ? state.fields?.[k] : undefined);

  if (state?.ok)
    return (
      <div role="status">
        <h3>Thank you, your message has been sent</h3>
        <p className="mut small">
          We reply within one working day. If you need to see a doctor sooner, please book online or call us.
        </p>
      </div>
    );

  return (
    <form
      action={action}
      onSubmit={(e) => {
        track("contact_submit");
        keepFieldsOnSubmit(action)(e);
      }}
      noValidate
    >
      {state && !state.ok ? (
        <p className="alert" role="alert">
          {state.message}
        </p>
      ) : null}
      <label className="field">
        Name
        <input
          name="name"
          autoComplete="name"
          required
          aria-invalid={!!err("name")}
          aria-describedby={err("name") ? "e-name" : undefined}
        />
        {err("name") ? (
          <span className="ferr" id="e-name">
            {err("name")}
          </span>
        ) : null}
      </label>
      <label className="field">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={!!err("email")}
          aria-describedby={err("email") ? "e-email" : undefined}
        />
        {err("email") ? (
          <span className="ferr" id="e-email">
            {err("email")}
          </span>
        ) : null}
      </label>
      <label className="field">
        Phone <span className="hint">Optional</span>
        <input name="phone" type="tel" autoComplete="tel" />
      </label>
      <label className="field">
        Message
        <textarea
          id="message"
          name="message"
          rows={4}
          required
          defaultValue={defaultMessage}
          aria-invalid={!!err("message")}
          aria-describedby="h-msg"
        />
        <span className="hint" id="h-msg">
          Please do not include health details in this form. This form is not monitored for emergencies: call
          112 or 999.
        </span>
        {err("message") ? <span className="ferr">{err("message")}</span> : null}
      </label>
      <div style={{ position: "absolute", left: -10000 }} aria-hidden="true">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <input type="hidden" name="startedAt" value={startedAt} />
      <label className="chk">
        <input name="privacy" type="checkbox" required aria-invalid={!!err("privacy")} />
        <span>
          I have read the <Link href="/privacy">privacy notice</Link>
        </span>
      </label>
      {err("privacy") ? <span className="ferr">{err("privacy")}</span> : null}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
