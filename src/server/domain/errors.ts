import "server-only";

/** Typed domain errors; the UI maps codes to friendly copy (src/lib/errors.ts). */
export type DomainErrorCode =
  | "SLOT_TAKEN"
  | "SLOT_INVALID"
  | "HOLD_EXPIRED"
  | "HOLD_REQUIRED"
  | "INSIDE_CANCEL_WINDOW"
  | "FORBIDDEN"
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "EMAIL_NOT_VERIFIED"
  | "CODE_INVALID"
  | "TOO_MANY_BOOKINGS"
  | "NOT_BOOKABLE"
  | "PAYMENT_UNAVAILABLE"
  | "CONFLICT"
  | "LAST_OWNER";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message?: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message ?? code);
    this.name = "DomainError";
  }
}

export const isDomainError = (e: unknown): e is DomainError => e instanceof DomainError;

/**
 * V-9: lock wait / serialization / pool-timeout failures under a burst on one slot. Callers map
 * these to SLOT_TAKEN ("This time was just taken") instead of a generic error.
 * Postgres: 55P03 lock_not_available (lock_timeout), 40001 serialization, 40P01 deadlock;
 * Prisma: P2028 (transaction start/close timeout), P2034 (write conflict / deadlock).
 */
export function isLockContention(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const raw = (e as { code?: unknown }).code;
  const code = typeof raw === "string" ? raw : "";
  if (["P2028", "P2034", "55P03", "40001", "40P01"].includes(code)) return true;
  const msg = e instanceof Error ? e.message : "";
  return /55P03|40001|40P01|lock timeout|could not serialize|deadlock detected|Unable to start a transaction|Transaction already closed|Transaction API error/i.test(
    msg,
  );
}
