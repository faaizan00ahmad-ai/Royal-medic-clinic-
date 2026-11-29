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
    </AuthShell>
  );
}
