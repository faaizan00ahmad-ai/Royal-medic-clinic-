"use client";
import { useActionState, useState } from "react";
import {
  confirmEnrolAction,
  loginAction,
  setPasswordAction,
  startEnrolAction,
  twoFactorAction,
} from "./actions";
import { keepFieldsOnSubmit } from "@/lib/formSubmit";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} onSubmit={keepFieldsOnSubmit(action)}>
      <label className="field">
        Email or username
        <input
          name="email"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <p className="err" role="alert">
        {state?.error ?? ""}
      </p>
      <button className="btn" type="submit" disabled={pending} style={{ width: "100%" }}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function TwoFactorForm() {
  const [state, action, pending] = useActionState(twoFactorAction, null);
  return (
    <form action={action} onSubmit={keepFieldsOnSubmit(action)}>
      <label className="field">
        6-digit code from your authenticator app (or a recovery code)
        <input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={12} />
      </label>
      <p className="err" role="alert">
        {state?.error ?? ""}
      </p>
      <button className="btn" type="submit" disabled={pending} style={{ width: "100%" }}>
        {pending ? "Checking…" : "Verify"}
      </button>
    </form>
  );
}

export function EnrolForm() {
  const [data, setData] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes)
    return (
      <div>
        <p className="alert">
          Save these recovery codes somewhere safe. Each works once if you lose your phone. They will not be
          shown again.
        </p>
        <pre style={{ background: "var(--page)", padding: 12, borderRadius: 12, columns: 2 }}>
          {codes.join("\n")}
        </pre>
        <a className="btn" href="/admin">
          Continue to the admin
        </a>
      </div>
    );
  if (!data)
    return (
      <button className="btn" type="button" onClick={async () => setData(await startEnrolAction())}>
        Set up 2-step verification
      </button>
    );
  return (
    <div>
      <p className="small mut">
        Scan this QR code with an authenticator app (Google Authenticator, Microsoft Authenticator,
        1Password…), then enter the 6-digit code.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL QR code */}
      <img src={data.qr} alt="QR code for your authenticator app" width={220} height={220} />
      <p className="small mut">
        Or enter this key: <code style={{ wordBreak: "break-all" }}>{data.secret}</code>
      </p>
      <label className="field">
        6-digit code
        <input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} />
      </label>
      <p className="err" role="alert">
        {err}
      </p>
      <button
        className="btn"
        type="button"
        onClick={async () => {
          const r = await confirmEnrolAction(data.secret, code);
          if (r.error) setErr(r.error);
          else setCodes(r.codes ?? []);
        }}
      >
        Confirm
      </button>
    </div>
  );
}

export function SetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(setPasswordAction, null);
  return (
    <form action={action} onSubmit={keepFieldsOnSubmit(action)}>
      <input type="hidden" name="token" value={token} />
      <label className="field">
        New password
        <span className="hint">At least 12 characters. A short sentence works well.</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={12} />
      </label>
      <label className="field">
        Repeat the password
        <input name="confirm" type="password" autoComplete="new-password" required minLength={12} />
      </label>
      <p className="err" role="alert">
        {state?.error ?? ""}
      </p>
      <button className="btn" type="submit" disabled={pending}>
        Set password
      </button>
    </form>
  );
}
