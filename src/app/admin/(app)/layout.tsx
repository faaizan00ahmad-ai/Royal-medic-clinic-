import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/site/Logo";
import { NavLinks, type NavItem } from "@/components/site/NavLinks";
import { Icon } from "@/components/ui/Icon";
import { requireStaff } from "../_lib/auth";
import { can, ROLE_LABELS, type Permission } from "@/server/domain/staff/permissions";
import { countNewEnquiries } from "@/server/domain/enquiries";
import { paymentsAreMocked } from "@/server/domain/payments";
import { initials } from "@/lib/format";
import { logoutAction } from "../login/actions";
import { DiaryPoller } from "../_lib/DiaryPoller";
import { devRelaxedSecurity } from "@/server/infra/devflags";
import { isDemo } from "@/server/infra/demo";

export const metadata: Metadata = {
  title: { default: "Clinic admin", template: "%s · Admin · Royal Medics" },
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const NAV: (NavItem & { perm: Permission })[] = [
  { href: "/admin", label: "Dashboard", icon: "grid", perm: "dashboard.view" },
  { href: "/admin/appointments", label: "Appointments", icon: "cal", perm: "appointments.view" },
  { href: "/admin/walk-in", label: "Walk-in", icon: "plus", perm: "appointments.manage" },
  { href: "/admin/patients", label: "Patients", icon: "user", perm: "patients.view" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "mail", perm: "enquiries.manage" },
  { href: "/admin/services", label: "Services", icon: "tag", perm: "services.manage" },
  { href: "/admin/questionnaires", label: "Questionnaires", icon: "help", perm: "questionnaires.manage" },
  { href: "/admin/doctors", label: "Doctors", icon: "user", perm: "doctors.manage" },
  { href: "/admin/hours", label: "Hours", icon: "clock", perm: "hours.manage" },
  { href: "/admin/closed-days", label: "Closed days", icon: "off", perm: "hours.manage" },
  { href: "/admin/content", label: "Content", icon: "home", perm: "content.manage" },
  { href: "/admin/settings", label: "Settings", icon: "home", perm: "settings.manage" },
  { href: "/admin/emails", label: "Emails", icon: "mail", perm: "emails.manage" },
  { href: "/admin/staff", label: "Staff", icon: "user", perm: "staff.manage" },
  { href: "/admin/export", label: "Export", icon: "tag", perm: "export.data" },
  { href: "/admin/privacy", label: "Privacy", icon: "lock", perm: "privacy.manage" },
  { href: "/admin/audit", label: "Audit log", icon: "clock", perm: "audit.view" },
  { href: "/admin/jobs", label: "Jobs", icon: "pulse", perm: "jobs.view" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireStaff();
  const newEnq = can(user, "enquiries.manage") ? await countNewEnquiries() : 0;
  const items = NAV.filter((n) => can(user, n.perm)).map(({ perm: _p, ...n }) =>
    n.href === "/admin/enquiries" ? { ...n, badge: newEnq } : n,
  );
  return (
    <>
      {devRelaxedSecurity() || paymentsAreMocked() ? (
        <div className="adminbar" role="status">
          {[
            isDemo() ? "DEMO: test data only, do not enter real patient information" : null,
            devRelaxedSecurity()
              ? isDemo()
                ? "sign-in without 2-step verification"
                : "DEV MODE: 2FA and password policy relaxed"
              : null,
            paymentsAreMocked() ? "payments simulated" : null,
            isDemo() ? "no emails sent" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      ) : null}
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="shell admin">
        <header className="topbar" style={{ flexWrap: "wrap" }}>
          <Logo href="/admin" tag="Admin" clipId="ca" />
          <NavLinks items={items} id="anav" label="Admin" />
          <div className="tools" style={{ order: 2 }}>
            <Link className="who" href="/admin/account" style={{ textDecoration: "none", color: "inherit" }}>
              <b>{user.name}</b>
              <span>{ROLE_LABELS[user.role]}</span>
            </Link>
            <span className="avatar" aria-hidden="true">
              {initials(user.name)}
            </span>
            <form action={logoutAction}>
              <button className="btn ghost" type="submit">
                Sign out
              </button>
            </form>
            {can(user, "enquiries.manage") ? (
              <Link
                className="circ"
                href="/admin/enquiries"
                aria-label={`Enquiries${newEnq ? `, ${newEnq} new` : ""}`}
              >
                <Icon name="bell" size={20} />
                {newEnq ? <i /> : null}
              </Link>
            ) : null}
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
      <DiaryPoller />
    </>
  );
}
