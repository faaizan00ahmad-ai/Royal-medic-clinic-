/** Friendly copy for domain error codes (prototype tone). */
export const ERROR_COPY: Record<string, string> = {
  SLOT_TAKEN: "Sorry, that time was just taken. Please pick another time.",
  SLOT_INVALID: "That time is no longer available. Please pick another time.",
  HOLD_EXPIRED: "Your held time has expired. Please choose a time again.",
  HOLD_REQUIRED: "Please choose a time first.",
  INSIDE_CANCEL_WINDOW: "Online changes close 24 hours before the appointment. Please phone the clinic.",
  FORBIDDEN: "You do not have permission to do that.",
  UNAUTHENTICATED: "Please sign in again.",
  NOT_FOUND: "We could not find that.",
  VALIDATION: "Please check the highlighted fields.",
  RATE_LIMITED: "Too many attempts. Please wait a few minutes and try again.",
  EMAIL_NOT_VERIFIED: "Please confirm your email with the code we sent.",
  CODE_INVALID: "That code is not right or has expired. Please try again or request a new code.",
  TOO_MANY_BOOKINGS: "You already have the maximum number of upcoming appointments. Please phone the clinic.",
  NOT_BOOKABLE: "This service cannot be booked online. Please phone the clinic.",
  PAYMENT_UNAVAILABLE:
    "Online payment is unavailable right now. Please choose pay at the clinic or try again.",
  CONFLICT: "Something changed in the meantime. Please refresh and try again.",
  LAST_OWNER: "There must always be at least one active owner.",
  UNKNOWN: "Something went wrong. Please try again, or phone the clinic.",
};

/** Persona 8: "Too many attempts. Please try again in 7 minutes." */
export function rateLimitedCopy(seconds: number): string {
  const m = Math.max(1, Math.ceil(seconds / 60));
  if (m > 90) {
    const h = Math.ceil(m / 60);
    return `Too many attempts. Please try again in about ${h} hours, or phone the clinic.`;
  }
  return `Too many attempts. Please try again in ${m} minute${m === 1 ? "" : "s"}.`;
}

export function errorCopy(code: string | undefined): string {
  return (code && ERROR_COPY[code]) || ERROR_COPY.UNKNOWN!;
}

export type ActionFail = { ok: false; error: string; message: string; fields?: Record<string, string> };
export type ActionResult<T = null> = { ok: true; data: T } | ActionFail;
