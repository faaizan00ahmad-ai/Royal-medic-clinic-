import { tokenIsValid } from "@/server/domain/staff/auth";
import { AuthShell } from "../../_lib/AuthShell";
import { SetPasswordForm } from "../../login/Forms";

export const metadata = { title: "Choose a new password", robots: { index: false } };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const ok = /^[A-Za-z0-9_-]{20,80}$/.test(token) && (await tokenIsValid(token));
  return (
    <AuthShell>
      <h1>Choose a new password</h1>
      {ok ? (
        <SetPasswordForm token={token} />
      ) : (
        <p className="alert">
          This link has expired or was already used. Ask the clinic owner for a new one.
        </p>
      )}
    </AuthShell>
  );
}
