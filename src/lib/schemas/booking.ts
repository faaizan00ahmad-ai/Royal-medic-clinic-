/** Booking wizard schemas shared by the client and the server action. */
import { z } from "zod";
import { AnswersSchema } from "./questionnaire";
import { PatientInputSchema } from "./patient";

export const RELATIONSHIPS = ["SELF", "PARENT", "GUARDIAN", "CARER", "SPOUSE_PARTNER", "OTHER"] as const;

export const HoldRequestSchema = z.object({
  serviceSlug: z.string().regex(/^[a-z0-9-]{1,80}$/),
  doctorId: z.string().regex(/^(any|[a-z0-9]{10,40})$/),
  start: z.string().datetime(),
});

export const ConsentsSchema = z.object({
  /** D-01: required acknowledgement that the booking service is not for emergencies. */
  emergency: z.literal(true, {
    message: "Please confirm you understand this booking service is not for emergencies",
  }),
  privacy: z.literal(true, { message: "Please confirm you have read the privacy notice" }),
  terms: z.literal(true, { message: "Please accept the booking and cancellation terms" }),
  comms: z.literal(true, { message: "We need to email you about this appointment" }),
  health: z.literal(true, { message: "Please confirm you understand how your health information is used" }),
  marketing: z.boolean().default(false),
});

export const BookingSubmitSchema = z.object({
  relationship: z.enum(RELATIONSHIPS).default("SELF"),
  /** Omitted when booking with the details of a recognised patient (device cookie / book-again link). */
  patient: PatientInputSchema.optional(),
  useKnown: z.boolean().default(false),
  againToken: z.string().max(200).optional(),
  answers: z.record(z.string().regex(/^[a-z0-9]{10,40}$/), AnswersSchema).default({}),
  uploadIds: z
    .array(z.string().regex(/^[a-z0-9]{10,40}$/))
    .max(10)
    .default([]),
  consents: ConsentsSchema,
  paymentChoice: z.enum(["ONLINE", "CLINIC"]),
  /** Opt-in: remember my details on this device (90-day cookie). Unticked by default. */
  remember: z.boolean().default(false),
});
export type BookingSubmitInput = z.input<typeof BookingSubmitSchema>;
export type BookingSubmit = z.output<typeof BookingSubmitSchema>;
