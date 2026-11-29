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
