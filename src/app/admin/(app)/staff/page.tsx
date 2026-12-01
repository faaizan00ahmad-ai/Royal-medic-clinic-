import { revalidatePath } from "next/cache";
import { requireStaff } from "../../_lib/auth";
import { AdminHead } from "../../_lib/ui";
import { ActionForm, Submit } from "../../_lib/ActionForm";
import { runAdmin, str } from "../../_lib/action";
import {
  changeRole,
  InviteSchema,
  inviteStaff,
  listStaff,
  reset2fa,
  sendPasswordReset,
  setActive,
  setUsername,
} from "@/server/domain/staff/users";
import { ROLE_LABELS, ROLE_SUMMARY } from "@/server/domain/staff/permissions";
import { listDoctorsForAdmin } from "@/server/domain/admin-catalogue";
import { fmtWhen } from "@/lib/time";
import type { Role } from "@/server/domain/audit";

export const metadata = { title: "Staff" };
const ROLES: Role[] = ["OWNER", "ADMIN", "RECEPTION", "DOCTOR"];

async function staffAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("staff.manage", async ({ actor }) => {
    const id = str(f, "id");
    const op = str(f, "op");
    let msg = "Saved.";
    if (op === "role") {
      await changeRole(actor, id, str(f, "role") as Role);
      msg = "Role changed.";
    } else if (op === "active") {
      await setActive(actor, id, str(f, "active") === "1");
      msg = str(f, "active") === "1" ? "Reactivated." : "Deactivated. Their sessions were signed out.";
    } else if (op === "username") {
      await setUsername(actor, id, str(f, "username"));
      msg = "Username saved.";
    } else if (op === "2fa") {
      await reset2fa(actor, id);
      msg = "2-step reset. They set it up again at next sign in.";
    } else if (op === "reset") {
      const r = await sendPasswordReset(actor, id);
      msg = r.devLink
        ? `Development mode (no email sent, also under Emails): ${r.devLink}`
        : "Password link emailed.";
    }
    revalidatePath("/admin/staff");
    return msg;
  });
}

async function inviteAction(_p: unknown, f: FormData) {
  "use server";
  return runAdmin("staff.manage", async ({ actor }) => {
    const r = await inviteStaff(
      actor,
      InviteSchema.parse({
        name: str(f, "name"),
        email: str(f, "email"),
        role: str(f, "role"),
        doctorId: str(f, "doctorId"),
      }),
    );
    revalidatePath("/admin/staff");
    return r.devLink
      ? `Development mode (no email sent, also under Emails): invitation link ${r.devLink}`
      : "Invitation sent. The link is valid for 72 hours.";
  });
}

export default async function Staff() {
  const { actor, user } = await requireStaff("staff.manage");
  const [staff, doctors] = await Promise.all([listStaff(actor), listDoctorsForAdmin(actor, true)]);
  return (
    <>
      <AdminHead
        title="Staff"
        intro="Everyone who can sign in. Each person uses a password and an authenticator app."
      />
      <div className="dash2">
        <div className="col">
          {staff.map((s) => (
            <div className="card" key={s.id}>
              <div className="cardhead">
                <div>
                  <b>{s.name}</b> {s.id === user.id ? <span className="pill grey">you</span> : null}
                  <br />
                  <small className="mut">{s.email}</small>
                </div>
                <span className="row" style={{ gap: 6 }}>
                  {!s.active ? <span className="pill bad">Deactivated</span> : null}
                  {!s.passwordHash ? <span className="pill warn">Invited</span> : null}
                  <span className={`pill ${s.totpEnabledAt ? "ok" : "warn"}`}>
                    {s.totpEnabledAt ? "2-step on" : "2-step off"}
                  </span>
                </span>
              </div>
              <p className="small mut" style={{ margin: "0 0 8px" }}>
                Last sign in: {s.lastLoginAt ? fmtWhen(s.lastLoginAt) : "never"}
              </p>
              <div className="actions">
                <ActionForm action={staffAction} className="row">
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="op" value="role" />
                  <label className="sr-only" htmlFor={`r-${s.id}`}>
                    Role
                  </label>
                  <select id={`r-${s.id}`} name="role" className="sel2" defaultValue={s.role}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <Submit className="btn ghost sm">Change role</Submit>
                </ActionForm>
                {user.role === "OWNER" ? (
                  <ActionForm action={staffAction} className="row">
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="op" value="username" />
                    <label className="sr-only" htmlFor={`u-${s.id}`}>
                      Username
                    </label>
                    <input
                      id={`u-${s.id}`}
                      name="username"
                      className="ti"
                      style={{ width: 140 }}
                      defaultValue={s.username ?? ""}
                      placeholder="username"
                    />
                    <Submit className="btn ghost sm">Save username</Submit>
                  </ActionForm>
                ) : null}
                <ActionForm action={staffAction} className="inline">
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="op" value="reset" />
                  <Submit className="btn ghost sm">
                    {s.passwordHash ? "Send password reset" : "Resend invite"}
                  </Submit>
                </ActionForm>
                <ActionForm
                  action={staffAction}
                  className="inline"
                  confirm="Reset 2-step verification for this person?"
                >
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="op" value="2fa" />
                  <Submit className="btn ghost sm">Reset 2-step</Submit>
                </ActionForm>
                <ActionForm
                  action={staffAction}
                  className="inline"
                  confirm={s.active ? "Deactivate this account?" : undefined}
                >
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="op" value="active" />
                  <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                  <Submit className="btn ghost sm danger">{s.active ? "Deactivate" : "Reactivate"}</Submit>
                </ActionForm>
              </div>
            </div>
          ))}
        </div>
        <div className="col">
          <ActionForm action={inviteAction} className="card" resetOnSuccess>
            <h2 style={{ fontSize: "1.05rem" }}>Invite a staff member</h2>
            <label className="field">
              Name
              <input name="name" required />
            </label>
            <label className="field">
              Email
              <input name="email" type="email" required />
            </label>
            <label className="field">
              Role
              <select name="role" defaultValue="RECEPTION">
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Doctor profile (for the Doctor role)
              <select name="doctorId" defaultValue="">
                <option value="">None</option>
                {doctors.map((d) => {
                  const owner = staff.find((x) => x.doctorId === d.id);
                  return (
                    <option key={d.id} value={d.id} disabled={!!owner}>
                      {d.name}
                      {owner ? ` (linked to ${owner.name})` : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <Submit>Send invitation</Submit>
          </ActionForm>
          <div className="card">
            <h2 style={{ fontSize: "1.05rem", marginBottom: 8 }}>What each role can do</h2>
            {ROLES.map((r) => (
              <p className="small" key={r} style={{ margin: "6px 0" }}>
                <b>{ROLE_LABELS[r]}:</b> {ROLE_SUMMARY[r]}
              </p>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
