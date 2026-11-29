import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loadSession, SESSION_COOKIE } from "@/server/domain/staff/auth";
import { AuthShell } from "../../_lib/AuthShell";
import { TwoFactorForm } from "../Forms";

export const metadata = { title: "2-step verification", robots: { index: false } };

export default async function TwoFactorPage() {
  const s = await loadSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) redirect("/admin/login");
  if (!s.needs2fa) redirect("/admin");
  return (
    <AuthShell>
      <h1>2-step verification</h1>
      <TwoFactorForm />
    </AuthShell>
  );
}
