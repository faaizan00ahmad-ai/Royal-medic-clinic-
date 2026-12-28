"use client";
import { useEffect, useRef } from "react";

/** Persona 7: moves focus to this heading when the page loads (e.g. the booking confirmation). */
export function FocusHeading({ children, ...rest }: React.HTMLAttributes<HTMLHeadingElement>) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} {...rest}>
      {children}
    </h1>
  );
}

/** Clears the booking wizard's saved details (sessionStorage) once a booking is confirmed. */
export function ClearBookingDraft() {
  useEffect(() => {
    try {
      sessionStorage.removeItem("rm_booking_details");
    } catch {
      /* storage unavailable */
    }
  }, []);
  return null;
}
