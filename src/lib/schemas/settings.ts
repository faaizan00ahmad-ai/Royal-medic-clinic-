/** Typed settings (Setting table, key -> JSON). Defaults live in code; DB rows override. */
import { z } from "zod";

export const BookingSettingsSchema = z.object({
  slotIntervalMin: z.number().int().min(5).max(60).default(15),
  minNoticeMin: z
    .number()
    .int()
    .min(0)
    .max(7 * 24 * 60)
    .default(60),
  maxDaysAhead: z.number().int().min(1).max(365).default(60),
  holdMinutes: z.number().int().min(5).max(30).default(20),
  checkoutHoldMinutes: z.number().int().min(31).max(60).default(35),
  cancelWindowHours: z.number().int().min(0).max(168).default(24),
  reminderOffsetsMin: z
    .array(
      z
        .number()
        .int()
        .min(15)
        .max(7 * 24 * 60),
    )
    .max(4)
    .default([1440, 120]),
  allowAnyDoctor: z.boolean().default(true),
  maxActiveBookingsPerPatient: z.number().int().min(1).max(20).default(3),
  /** Medical card / GP visit card holders: never charged online; "FREE" books at €0. */
  medicalCardMode: z.enum(["CLINIC_ONLY", "FREE"]).default("CLINIC_ONLY"),
  medicalCardNote: z
    .string()
    .max(600)
    .default(
      "Medical card and GP visit card holders: please phone the clinic before booking so we can confirm the correct fee. You will not be charged online.",
    ),
  eveningStartNote: z.string().max(200).default("Friday and Saturday evening clinics until 10pm"),
});
export type BookingSettings = z.infer<typeof BookingSettingsSchema>;

export const PoliciesSettingsSchema = z.object({
  privacyVersion: z.string().default("privacy-2026-11-29"),
  termsVersion: z.string().default("terms-2026-11-29"),
  cancellationVersion: z.string().default("cancellation-2026-11-29"),
  cancellationText: z
    .string()
    .default(
      "Free cancellation or changes up to 24 hours before your appointment. Inside 24 hours, please phone the clinic.",
    ),
  noShowText: z.string().default(""),
});
export type PoliciesSettings = z.infer<typeof PoliciesSettingsSchema>;

export const ClinicalSettingsSchema = z.object({
  adminCanViewClinical: z.boolean().default(false),
  uploadsEnabled: z.boolean().default(true),
  maxUploadMB: z.number().int().min(1).max(10).default(4),
  maxUploads: z.number().int().min(0).max(10).default(5),
  /** D-02: questionnaire keys whose answer-driven 112/999 safety messages are switched OFF (default: all on). */
  redFlagMessagesOff: z.array(z.string()).default([]),
});
export type ClinicalSettings = z.infer<typeof ClinicalSettingsSchema>;

export const ReviewItemSchema = z.object({
  author: z.string(),
  rating: z.number(),
  relativeTime: z.string(),
  text: z.string(),
});
export const ReviewsSettingsSchema = z.object({
  placeId: z.string().default(""),
  profileUrl: z.string().default(""),
  cache: z
    .object({
      rating: z.number(),
      count: z.number().int(),
      mapsUri: z.string(),
      reviews: z.array(ReviewItemSchema),
    })
    .nullable()
    .default(null),
  fetchedAt: z.string().nullable().default(null),
});
export type ReviewsSettings = z.infer<typeof ReviewsSettingsSchema>;

export const SeoSettingsSchema = z.object({
  defaultTitle: z.string().default("Private GP & Specialists Dublin · Royal Medics"),
  defaultDescription: z
    .string()
    .default(
      "Private GP and consultant-led care in Dublin from a multidisciplinary medical team. See the price first and book online. Friday and Saturday evening clinics.",
    ),
});
export type SeoSettings = z.infer<typeof SeoSettingsSchema>;

export const SecuritySettingsSchema = z.object({
  require2fa: z.boolean().default(true),
  sessionIdleMin: z.number().int().min(5).max(240).default(30),
  sessionMaxHours: z.number().int().min(1).max(24).default(8),
});
export type SecuritySettings = z.infer<typeof SecuritySettingsSchema>;

export const AnalyticsSettingsSchema = z.object({ ga4Id: z.string().default("") });

export const SETTINGS = {
  booking: BookingSettingsSchema,
  policies: PoliciesSettingsSchema,
  clinical: ClinicalSettingsSchema,
  reviews: ReviewsSettingsSchema,
  seo: SeoSettingsSchema,
  security: SecuritySettingsSchema,
  analytics: AnalyticsSettingsSchema,
} as const;
export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]>;
