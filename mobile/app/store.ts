/** What the app keeps on the phone: bookings made in the app, and (only if asked) the patient's details. */
import type { PatientFormValues } from "@/lib/schemas/patient";

export interface SavedBooking {
  id: string;
  serviceName: string;
  startsAt: string;
  durationMin: number;
  doctorName: string;
  patientName: string;
  price: string;
  payAt: "CLINIC" | "ONLINE";
  manageUrl?: string;
  checkoutUrl?: string;
  createdAt: string;
}

const BOOKINGS = "rm.bookings";
const DETAILS = "rm.details";

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const bookings = (): SavedBooking[] =>
  read<SavedBooking[]>(BOOKINGS, []).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

export function addBooking(b: SavedBooking) {
  localStorage.setItem(BOOKINGS, JSON.stringify([...read<SavedBooking[]>(BOOKINGS, []), b]));
}

export function removeBooking(id: string) {
  localStorage.setItem(BOOKINGS, JSON.stringify(read<SavedBooking[]>(BOOKINGS, []).filter((b) => b.id !== id)));
}

/** Contact details only (never health answers), saved only when the patient ticks the box. */
export const savedDetails = () => read<Partial<PatientFormValues> | null>(DETAILS, null);
export const saveDetails = (d: Partial<PatientFormValues>) => localStorage.setItem(DETAILS, JSON.stringify(d));
export const forgetDetails = () => localStorage.removeItem(DETAILS);
