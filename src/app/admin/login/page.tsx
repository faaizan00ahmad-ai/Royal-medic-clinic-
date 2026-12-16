import type { Metadata } from "next";
import { AuthShell } from "../_lib/AuthShell";
import { LoginForm } from "./Forms";

export const metadata: Metadata = { title: "Admin sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  const { set } = await searchParams;
  return (
    <AuthShell>
      <p className="eyebrow">Staff only</p>
      <h1>Admin sign in</h1>
      <p className="mut small" style={{ margin: "0 0 16px" }}>
        Sign in with your password, then your authenticator code.
      </p>
      {set ? <p className="note">Your password is set. Please sign in.</p> : null}
      <LoginForm />
      <details className="small mut" style={{ marginTop: 16 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--brand)" }}>
          Forgot your password or lost your phone?
        </summary>
        <p style={{ margin: "8px 0 0" }}>
          Ask the clinic owner to send you a reset link (Admin → Staff → Send password reset, or Reset
          2-step). For safety, an account locks for 15 minutes after 5 wrong passwords.
        </p>
      </details>
    </AuthShell>
  );
}
