import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loadSession, SESSION_COOKIE } from "@/server/domain/staff/auth";
import { AuthShell } from "../_lib/AuthShell";
import { EnrolForm } from "../login/Forms";

export const metadata = { title: "Set up 2-step verification", robots: { index: false } };

export default async function SetupPage() {
  const s = await loadSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) redirect("/admin/login");
  if (s.needs2fa) redirect("/admin/login/2fa");
  return (
    <AuthShell>
      <h1>2-step verification</h1>
      <p className="mut small">
        {s.user.totpEnabled
          ? "2-step verification is on. You can set it up again on a new phone (the old one stops working)."
          : "Protect patient information: every staff account uses a password and an authenticator app."}
      </p>
      <EnrolForm />
    </AuthShell>
  );
}
