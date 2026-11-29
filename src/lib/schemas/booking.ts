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
  privacy: z.literal(true, { message: "Please confirm you have read the privacy notice" }),
  terms: z.literal(true, { message: "Please accept the booking and cancellation terms" }),
  comms: z.literal(true, { message: "We need to email you about this appointment" }),
  health: z.literal(true, { message: "Please confirm you understand how your health information is used" }),
  marketing: z.boolean().default(false),
});

export const BookingSubmitSchema = z.object({
  patientMode: z.enum(["new", "existing"]),
  existingPatientId: z.string().regex(/^[a-z0-9]{10,40}$/).optional(),
  relationship: z.enum(RELATIONSHIPS).default("SELF"),
  patient: PatientInputSchema,
  answers: z.record(z.string().regex(/^[a-z0-9]{10,40}$/), AnswersSchema).default({}),
  uploadIds: z.array(z.string().regex(/^[a-z0-9]{10,40}$/)).max(10).default([]),
  consents: ConsentsSchema,
  paymentChoice: z.enum(["ONLINE", "CLINIC"]),
});
export type BookingSubmitInput = z.input<typeof BookingSubmitSchema>;
export type BookingSubmit = z.output<typeof BookingSubmitSchema>;

export const OtpRequestSchema = z.object({ email: z.string().trim().toLowerCase().email().max(200) });
export const OtpVerifySchema = z.object({ email: z.string().trim().toLowerCase().email().max(200), code: z.string().regex(/^\d{6}$/) });
