import "server-only";
import { DomainError } from "../errors";
import type { Actor, Role, StaffUser } from "../audit";

/** Roles -> permissions, single source of truth (architecture.md §8.2). */
export type Permission =
  | "dashboard.view"
  | "appointments.view"
  | "appointments.manage"
  | "payments.markPaid"
  | "payments.refund"
  | "patients.view"
  | "patients.edit"
  | "clinical.view"
  | "enquiries.manage"
  | "services.manage"
  | "questionnaires.manage"
  | "questionnaires.approve"
  | "doctors.manage"
  | "hours.manage"
  | "content.manage"
  | "settings.manage"
  | "emails.manage"
  | "staff.manage"
  | "export.data"
  | "privacy.manage"
  | "audit.view"
  | "jobs.view";

const ALL: Permission[] = [
  "dashboard.view",
  "appointments.view",
  "appointments.manage",
  "payments.markPaid",
  "payments.refund",
  "patients.view",
  "patients.edit",
  "clinical.view",
  "enquiries.manage",
  "services.manage",
  "questionnaires.manage",
  "questionnaires.approve",
  "doctors.manage",
  "hours.manage",
  "content.manage",
  "settings.manage",
  "emails.manage",
  "staff.manage",
  "export.data",
  "privacy.manage",
  "audit.view",
  "jobs.view",
];

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  OWNER: new Set(ALL),
  // clinical.view for ADMIN depends on the clinical.adminCanViewClinical setting (checked in canViewClinical).
  ADMIN: new Set(ALL.filter((p) => p !== "clinical.view" && p !== "questionnaires.approve")),
  RECEPTION: new Set<Permission>([
    "dashboard.view",
    "appointments.view",
    "appointments.manage",
    "payments.markPaid",
    "patients.view",
    "patients.edit",
    "enquiries.manage",
  ]),
  // DOCTOR: scoped to own appointments/patients/hours by the domain functions.
  DOCTOR: new Set<Permission>([
    "dashboard.view",
    "appointments.view",
    "appointments.manage",
    "patients.view",
    "patients.edit",
    "clinical.view",
    "hours.manage",
    "questionnaires.approve",
  ]),
};

export const ROLE_LABELS: Record<Role, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  RECEPTION: "Receptionist",
  DOCTOR: "Doctor",
};

export const ROLE_SUMMARY: Record<Role, string> = {
  OWNER: "Everything, including staff, prices, exports and clinical information.",
  ADMIN: "Everything except clinical information (unless enabled in settings) and owner accounts.",
  RECEPTION:
    "Appointments, walk-ins, payments at the desk and enquiries. No prices, staff, exports or health answers.",
  DOCTOR: "Their own appointments, patients, health answers and hours.",
};

export function can(user: StaffUser, p: Permission): boolean {
  return ROLE_PERMISSIONS[user.role].has(p);
}

export function assertCan(actor: Actor, p: Permission): StaffUser {
  if (actor.type !== "USER") throw new DomainError("FORBIDDEN");
  if (!can(actor.user, p)) throw new DomainError("FORBIDDEN");
  return actor.user;
}

/** DOCTOR users only see their own appointments; others see all. */
export function doctorScope(user: StaffUser): { doctorId?: string } {
  return user.role === "DOCTOR" ? { doctorId: user.doctorId ?? "__none__" } : {};
}

export function canViewClinical(
  user: StaffUser,
  appointmentDoctorId: string,
  adminCanViewClinical: boolean,
): boolean {
  if (user.role === "OWNER") return true;
  if (user.role === "DOCTOR") return user.doctorId === appointmentDoctorId;
  if (user.role === "ADMIN") return adminCanViewClinical;
  return false;
}
