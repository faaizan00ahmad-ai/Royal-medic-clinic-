import Link from "next/link";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { runAdmin, str } from "../../_lib/action";
import { changePassword } from "@/server/domain/staff/auth";
import { ROLE_LABELS } from "@/server/domain/staff/permissions";

export const metadata = { title: "My account" };

async function pwAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("dashboard.view", async ({ actor }) => {
    if (str(f, "next") !== str(f, "confirm")) throw new Error("The two new passwords do not match.");
    await changePassword(actor, str(f, "current"), str(f, "next"));
    return "Password changed.";
  });
}

export default async function Account() {
  const { user } = await requireStaff();
  return (
    <>
      <AdminHead title="My account" intro={`${user.name} · ${user.email} · ${ROLE_LABELS[user.role]}`} />
      <div className="dash2">
        <ActionForm action={pwAction} className="card" resetOnSuccess>
          <h2 style={{ fontSize: "1.05rem" }}>Change password</h2>
          <label className="field">
            Current password
            <input name="current" type="password" autoComplete="current-password" required />
          </label>
          <label className="field">
            New password (at least 12 characters)
            <input name="next" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          <label className="field">
            Repeat new password
            <input name="confirm" type="password" autoComplete="new-password" minLength={12} required />
          </label>
          <Submit>Change password</Submit>
        </ActionForm>
        <div className="card">
          <h2 style={{ fontSize: "1.05rem" }}>2-step verification</h2>
          <p className="mut small">
            {user.totpEnabled
              ? "On. Use your authenticator app at each sign in."
              : "Off. We strongly recommend turning it on."}
          </p>
          <Link className="btn ghost" href="/admin/setup-2fa">
            {user.totpEnabled ? "Move to a new phone" : "Turn on 2-step verification"}
          </Link>
        </div>
      </div>
    </>
  );
}
