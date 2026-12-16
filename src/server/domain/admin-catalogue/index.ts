import "server-only";
/**
 * Admin-managed catalogue and site content: services and prices, doctors, hours,
 * extra sessions, closures, content blocks, FAQs, clinic details and settings.
 * Every mutation audits and invalidates the public cache tags (E12 admin -> site sync).
 */
import { z } from "zod";
import { db, Prisma } from "@/server/infra/db";
import { invalidate, TAGS } from "@/server/infra/cache";
import { setSetting } from "@/server/infra/settings";
import { CONTENT_SCHEMAS, type ContentKey } from "@/lib/content";
import { SETTINGS, type SettingKey, type SettingValue } from "@/lib/schemas/settings";
import { normaliseEircode, slugify } from "@/lib/format";
import { addDays, dateStrToDb, dbDateToStr, isDateStr, localParts, localToUtc, todayLocal } from "@/lib/time";
import { DomainError } from "../errors";
import { audit, type Actor } from "../audit";
import { assertCan } from "../staff/permissions";
import { irishPublicHolidays } from "@/lib/irishHolidays";

// ───────────────────────── Services ─────────────────────────

export async function listServicesForAdmin(actor: Actor, forBooking = false) {
  assertCan(actor, forBooking ? "appointments.manage" : "services.manage");
  return db.service.findMany({
    orderBy: [{ sort: "asc" }, { name: "asc" }],
    include: { category: true, doctors: true, questionnaires: true },
  });
}

export const ServiceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(80).optional(),
  categoryId: z
    .string()
    .optional()
    .transform((v) => v || null),
  shortDescription: z.string().trim().max(300).default(""),
  body: z.string().max(20_000).default(""),
  highlights: z
    .string()
    .max(2000)
    .default("")
    .transform((v) =>
      v
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 10),
    ),
  durationMin: z.coerce
    .number()
    .int()
    .min(5)
    .max(240)
    .refine((n) => n % 5 === 0, "Use multiples of 5 minutes"),
  bufferAfterMin: z.coerce.number().int().min(0).max(60).default(0),
  priceEuro: z.string().trim().max(10).default(""),
  priceText: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => v || null),
  paymentMode: z.enum(["ONLINE_ONLY", "CLINIC_ONLY", "BOTH"]),
  phone: z.boolean().default(false),
  inPerson: z.boolean().default(true),
  bookableOnline: z.boolean().default(false),
  active: z.boolean().default(true),
  showOnPrices: z.boolean().default(true),
  requiresGeneralQuestionnaire: z.boolean().default(true),
  eligibilityNote: z
    .string()
    .trim()
    .max(400)
    .optional()
    .transform((v) => v || null),
  preVisitInstructions: z
    .string()
    .trim()
    .max(600)
    .optional()
    .transform((v) => v || null),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null)
    .refine((v) => !v || /^(https:\/\/|\/)/.test(v), "Use an https:// or /images/ URL"),
  seoTitle: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => v || null),
  seoDescription: z
    .string()
    .trim()
    .max(170)
    .optional()
    .transform((v) => v || null),
  sort: z.coerce.number().int().min(0).max(10_000).default(100),
  doctorIds: z.array(z.string()).default([]),
});
export type ServiceInput = z.infer<typeof ServiceSchema>;

function priceCentsOf(s: string): number | null {
  if (!s) return null;
  const n = Number(s.replace(/[€,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > 10_000)
    throw new DomainError("VALIDATION", "Enter a valid price, e.g. 60 or 60.50");
  return Math.round(n * 100);
}

export async function saveService(actor: Actor, id: string | null, input: ServiceInput) {
  assertCan(actor, "services.manage");
  const priceCents = priceCentsOf(input.priceEuro);
  if (input.bookableOnline && priceCents === null)
    throw new DomainError("VALIDATION", "Bookable services need a price (0 for free).");
  const slug = slugify(input.slug || input.name);
  if (!slug) throw new DomainError("VALIDATION", "Enter a name.");
  const channels: ("IN_PERSON" | "PHONE")[] = [
    ...(input.inPerson ? (["IN_PERSON"] as const) : []),
    ...(input.phone ? (["PHONE"] as const) : []),
  ];
  const data = {
    name: input.name,
    slug,
    categoryId: input.categoryId,
    shortDescription: input.shortDescription,
    body: input.body,
    highlights: input.highlights,
    durationMin: input.durationMin,
    bufferAfterMin: input.bufferAfterMin,
    priceCents,
    priceText: input.priceText,
    paymentMode: input.paymentMode,
    channels: channels.length ? channels : (["IN_PERSON"] as ("IN_PERSON" | "PHONE")[]),
    bookableOnline: input.bookableOnline,
    active: input.active,
    showOnPrices: input.showOnPrices,
    requiresGeneralQuestionnaire: input.requiresGeneralQuestionnaire,
    eligibilityNote: input.eligibilityNote,
    preVisitInstructions: input.preVisitInstructions,
    imageUrl: input.imageUrl,
    seoTitle: input.seoTitle,
    seoDescription: input.seoDescription,
    sort: input.sort,
  };
  const before = id ? await db.service.findUnique({ where: { id } }) : null;
  try {
    const saved = await db.$transaction(async (tx) => {
      const s = id ? await tx.service.update({ where: { id }, data }) : await tx.service.create({ data });
      await tx.doctorService.deleteMany({ where: { serviceId: s.id, doctorId: { notIn: input.doctorIds } } });
      for (const doctorId of input.doctorIds)
        await tx.doctorService.upsert({
          where: { doctorId_serviceId: { doctorId, serviceId: s.id } },
          update: {},
          create: { doctorId, serviceId: s.id },
        });
      const changed = before
        ? (Object.keys(data) as (keyof typeof data)[]).filter(
            (k) => JSON.stringify(before[k]) !== JSON.stringify(data[k]),
          )
        : ["created"];
      await audit(tx, actor, id ? "service.update" : "service.create", {
        entityType: "Service",
        entityId: s.id,
        summary: `${id ? "Updated" : "Created"} service ${s.name}${before && before.priceCents !== priceCents ? ` (price ${before.priceCents ?? "—"} → ${priceCents ?? "—"} cents)` : ""}`,
        meta: { changed },
      });
      return s;
    });
    invalidate([
      TAGS.services,
      TAGS.prices,
      TAGS.service(saved.slug),
      ...(before && before.slug !== saved.slug ? [TAGS.service(before.slug)] : []),
    ]);
    return saved;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new DomainError("CONFLICT", "Another service already uses that web address (slug).");
    throw e;
  }
}

/** One-click switch between online booking and "enquire" (same rules as the full edit form). */
export async function setServiceBookable(actor: Actor, id: string, bookableOnline: boolean) {
  assertCan(actor, "services.manage");
  const before = await db.service.findUniqueOrThrow({ where: { id } });
  if (bookableOnline && before.priceCents === null)
    throw new DomainError("VALIDATION", `Add a price to ${before.name} before turning on online booking.`);
  const saved = await db.$transaction(async (tx) => {
    const s = await tx.service.update({ where: { id }, data: { bookableOnline } });
    await audit(tx, actor, "service.update", {
      entityType: "Service",
      entityId: s.id,
      summary: `${bookableOnline ? "Turned on" : "Turned off"} online booking for ${s.name}`,
      meta: { changed: ["bookableOnline"] },
    });
    return s;
  });
  invalidate([TAGS.services, TAGS.prices, TAGS.service(saved.slug)]);
  return saved;
}

export async function deleteService(actor: Actor, id: string) {
  assertCan(actor, "services.manage");
  const s = await db.service.findUniqueOrThrow({
    where: { id },
    include: { _count: { select: { appointments: true } } },
  });
  if (s._count.appointments)
    throw new DomainError(
      "CONFLICT",
      "This service has bookings, so it cannot be deleted. Untick “Show on website” to hide it instead.",
    );
  await db.$transaction(async (tx) => {
    await tx.service.delete({ where: { id } });
    await audit(tx, actor, "service.delete", {
      entityType: "Service",
      entityId: id,
      summary: `Deleted service ${s.name}`,
    });
  });
  invalidate([TAGS.services, TAGS.prices, TAGS.service(s.slug)]);
}

export async function listCategories() {
  return db.serviceCategory.findMany({ orderBy: { sort: "asc" } });
}

// ───────────────────────── Doctors ─────────────────────────

export async function listDoctorsForAdmin(actor: Actor, forBooking = false) {
  assertCan(actor, forBooking ? "appointments.manage" : "hours.manage");
  return db.doctor.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] });
}

export const DoctorSchema = z.object({
  name: z.string().trim().min(2).max(80),
  title: z.string().trim().max(80).default("General Practitioner"),
  qualifications: z.string().trim().max(200).default(""),
  imcNumber: z
    .string()
    .trim()
    .max(10)
    .optional()
    .transform((v) => v || null)
    .refine((v) => !v || /^\d{3,7}$/.test(v), "The Medical Council number is digits only"),
  bio: z.string().trim().max(2000).default(""),
  expertise: z
    .string()
    .max(500)
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 12),
    ),
  yearsExperience: z.coerce.number().int().min(0).max(70).optional().catch(undefined),
  photoUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
  showOnSite: z.boolean().default(true),
  bookableOnline: z.boolean().default(true),
  sort: z.coerce.number().int().min(0).max(1000).default(0),
});

export async function saveDoctor(actor: Actor, id: string | null, input: z.infer<typeof DoctorSchema>) {
  const user = assertCan(
    actor,
    actor.type === "USER" && actor.user.role === "DOCTOR" ? "hours.manage" : "doctors.manage",
  );
  if (user.role === "DOCTOR" && (!id || id !== user.doctorId)) throw new DomainError("FORBIDDEN");
  // D-08: Medical Council Guide 60.4: a doctor shown on the website must show their registration number.
  if (input.showOnSite && !input.imcNumber && user.role !== "DOCTOR")
    throw new DomainError(
      "VALIDATION",
      "Add the Medical Council registration number before showing this doctor on the website, or untick “Show on the website”.",
    );
  const data = { ...input, yearsExperience: input.yearsExperience ?? null };
  const saved = await db.$transaction(async (tx) => {
    const d = id
      ? await tx.doctor.update({
          where: { id },
          data:
            user.role === "DOCTOR"
              ? { bio: data.bio, expertise: data.expertise, qualifications: data.qualifications }
              : data,
        })
      : await tx.doctor.create({
          data: { ...data, slug: `${slugify(input.name)}-${Date.now().toString(36).slice(-4)}` },
        });
    await audit(tx, actor, id ? "doctor.update" : "doctor.create", {
      entityType: "Doctor",
      entityId: d.id,
      summary: `${id ? "Updated" : "Added"} doctor ${d.name}`,
    });
    return d;
  });
  invalidate([TAGS.doctors]);
  return saved;
}

// ───────────────────────── Hours, extra sessions, closures ─────────────────────────

const Range = z
  .object({
    weekday: z.number().int().min(0).max(6),
    startMin: z.number().int().min(0).max(1439),
    endMin: z.number().int().min(1).max(1440),
  })
  .refine((r) => r.endMin > r.startMin, "End must be after start");

/** Replace weekly hours for a doctor (doctorId) or the public clinic hours (null). */
export async function saveWeeklyHours(
  actor: Actor,
  doctorId: string | null,
  ranges: z.infer<typeof Range>[],
) {
  const user = assertCan(actor, "hours.manage");
  if (user.role === "DOCTOR" && doctorId !== user.doctorId) throw new DomainError("FORBIDDEN");
  const parsed = z.array(Range).max(28).parse(ranges);
  const location = await db.location.findFirstOrThrow({ where: { active: true }, orderBy: { sort: "asc" } });
  await db.$transaction(async (tx) => {
    await tx.weeklyHours.deleteMany({ where: { locationId: location.id, doctorId } });
    await tx.weeklyHours.createMany({
      data: parsed.map((r) => ({ ...r, locationId: location.id, doctorId })),
    });
    await audit(tx, actor, "hours.update", {
      entityType: doctorId ? "Doctor" : "Location",
      entityId: doctorId ?? location.id,
      summary: `Updated ${doctorId ? "doctor" : "clinic opening"} hours`,
    });
  });
  invalidate([TAGS.hours]);
  // D-19: list upcoming bookings that now fall outside this doctor's hours (they are kept; staff decide).
  if (!doctorId) return { outside: [] as { id: string; reference: string; startsAt: Date }[] };
  const upcoming = await db.appointment.findMany({
    where: { doctorId, startsAt: { gt: new Date() }, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } },
    select: { id: true, reference: true, startsAt: true, endsAt: true },
    orderBy: { startsAt: "asc" },
    take: 500,
  });
  const extras = await db.extraSession.findMany({
    where: { doctorId, date: { gte: dateStrToDb(todayLocal(new Date())) } },
  });
  const outside = upcoming.filter((ap) => {
    const st = localParts(ap.startsAt);
    const end = st.minutes + Math.round((ap.endsAt.getTime() - ap.startsAt.getTime()) / 60_000);
    const inWeekly = parsed.some(
      (r) => r.weekday === st.weekday && r.startMin <= st.minutes && end <= r.endMin,
    );
    const inExtra = extras.some(
      (e) => dbDateToStr(e.date) === st.date && e.startMin <= st.minutes && end <= e.endMin,
    );
    return !inWeekly && !inExtra;
  });
  return { outside: outside.map(({ id, reference, startsAt }) => ({ id, reference, startsAt })) };
}

export async function listHours(doctorId: string | null) {
  return db.weeklyHours.findMany({ where: { doctorId }, orderBy: [{ weekday: "asc" }, { startMin: "asc" }] });
}

export async function listExtraSessions(actor: Actor) {
  const user = assertCan(actor, "hours.manage");
  return db.extraSession.findMany({
    where: {
      date: { gte: dateStrToDb(todayLocal(new Date())) },
      ...(user.role === "DOCTOR" ? { doctorId: user.doctorId ?? "" } : {}),
    },
    orderBy: { date: "asc" },
    include: { doctor: { select: { name: true } } },
  });
}

export async function addExtraSession(
  actor: Actor,
  input: { doctorId: string; date: string; startMin: number; endMin: number; note?: string },
) {
  const user = assertCan(actor, "hours.manage");
  if (user.role === "DOCTOR" && input.doctorId !== user.doctorId) throw new DomainError("FORBIDDEN");
  if (!isDateStr(input.date) || input.endMin <= input.startMin)
    throw new DomainError("VALIDATION", "Check the date and times.");
  const location = await db.location.findFirstOrThrow({ where: { active: true }, orderBy: { sort: "asc" } });
  await db.$transaction(async (tx) => {
    const e = await tx.extraSession.create({
      data: {
        locationId: location.id,
        doctorId: input.doctorId,
        date: dateStrToDb(input.date),
        startMin: input.startMin,
        endMin: input.endMin,
        note: input.note ?? null,
      },
    });
    await audit(tx, actor, "hours.extra_add", {
      entityType: "ExtraSession",
      entityId: e.id,
      summary: `Added extra session on ${input.date}`,
    });
  });
}

export async function deleteExtraSession(actor: Actor, id: string) {
  const user = assertCan(actor, "hours.manage");
  const e = await db.extraSession.findUniqueOrThrow({ where: { id } });
  if (user.role === "DOCTOR" && e.doctorId !== user.doctorId) throw new DomainError("FORBIDDEN");
  await db.$transaction(async (tx) => {
    await tx.extraSession.delete({ where: { id } });
    await audit(tx, actor, "hours.extra_delete", {
      entityType: "ExtraSession",
      entityId: id,
      summary: "Removed extra session",
    });
  });
}

export async function listClosures(actor: Actor) {
  const user = assertCan(actor, "hours.manage");
  return db.timeOff.findMany({
    where: {
      endDate: { gte: dateStrToDb(todayLocal(new Date())) },
      ...(user.role === "DOCTOR" ? { OR: [{ doctorId: user.doctorId ?? "" }, { doctorId: null }] } : {}),
    },
    orderBy: { startDate: "asc" },
    include: { doctor: { select: { name: true } } },
  });
}

export const ClosureSchema = z.object({
  doctorId: z
    .string()
    .optional()
    .transform((v) => v || null),
  startDate: z.string().refine(isDateStr, "Choose a start date"),
  endDate: z.string().refine(isDateStr, "Choose an end date"),
  startMin: z.number().int().min(0).max(1439).nullable(),
  endMin: z.number().int().min(1).max(1440).nullable(),
  reason: z.string().trim().max(120).default(""),
  showOnSite: z.boolean().default(true),
});

/**
 * Persona 4: add Irish public holidays for `year` as whole-clinic closures. Idempotent: a day
 * that already has a whole-clinic closure starting on it is skipped. Past dates are skipped.
 */
export async function addBankHolidays(actor: Actor, year: number) {
  assertCan(actor, "hours.manage");
  if (!Number.isInteger(year) || year < 2024 || year > 2100)
    throw new DomainError("VALIDATION", "Choose a valid year.");
  const today = todayLocal(new Date());
  const days = irishPublicHolidays(year).filter((h) => h.date >= today);
  const existing = await db.timeOff.findMany({
    where: { doctorId: null, startDate: { in: days.map((h) => dateStrToDb(h.date)) } },
    select: { startDate: true },
  });
  const have = new Set(existing.map((e) => dbDateToStr(e.startDate)));
  const add = days.filter((h) => !have.has(h.date));
  if (add.length) {
    await db.$transaction(async (tx) => {
      await tx.timeOff.createMany({
        data: add.map((h) => ({
          startDate: dateStrToDb(h.date),
          endDate: dateStrToDb(h.date),
          reason: `Bank holiday: ${h.name}`,
          showOnSite: true,
        })),
      });
      await audit(tx, actor, "closure.add", {
        entityType: "TimeOff",
        summary: `Added ${add.length} bank holiday closure(s) for ${year}`,
      });
    });
    invalidate([TAGS.closures]);
  }
  return { added: add.length, skipped: days.length - add.length };
}

/** Add a closure; returns active appointments that clash so staff can cancel and notify. */
export async function addClosure(actor: Actor, input: z.infer<typeof ClosureSchema>) {
  const user = assertCan(actor, "hours.manage");
  if (user.role === "DOCTOR" && input.doctorId !== user.doctorId) throw new DomainError("FORBIDDEN");
  if (input.endDate < input.startDate)
    throw new DomainError("VALIDATION", "The end date is before the start date.");
  const t = await db.$transaction(async (tx) => {
    const row = await tx.timeOff.create({
      data: {
        doctorId: input.doctorId,
        startDate: dateStrToDb(input.startDate),
        endDate: dateStrToDb(input.endDate),
        startMin: input.startMin,
        endMin: input.endMin,
        reason: input.reason,
        showOnSite: input.showOnSite,
      },
    });
    await audit(tx, actor, "closure.add", {
      entityType: "TimeOff",
      entityId: row.id,
      summary: `Added ${input.doctorId ? "doctor time off" : "clinic closure"} ${input.startDate}${input.endDate !== input.startDate ? ` to ${input.endDate}` : ""}`,
    });
    return row;
  });
  invalidate([TAGS.closures]);
  return {
    id: t.id,
    clashes: await closureClashes(t.id, user.role === "DOCTOR" ? (user.doctorId ?? null) : undefined),
  };
}

/**
 * Active bookings that fall inside a closure (BUG-4.3): exact local window in the clinic
 * timezone (whole days or the given times), any overlap, including checked-in and live holds.
 */
export async function closureClashes(closureId: string, onlyDoctorId?: string | null) {
  const t = await db.timeOff.findUnique({ where: { id: closureId } });
  if (!t) return [];
  // V-7: a doctor only ever sees (and can act on) their own patients' bookings.
  if (onlyDoctorId !== undefined && t.doctorId && t.doctorId !== onlyDoctorId) return [];
  const doctorFilter = onlyDoctorId !== undefined ? (onlyDoctorId ?? "") : t.doctorId;
  const startDate = dbDateToStr(t.startDate);
  const endDate = dbDateToStr(t.endDate);
  const partial = t.startMin !== null && t.endMin !== null;
  const rows = await db.appointment.findMany({
    where: {
      ...(doctorFilter !== null ? { doctorId: doctorFilter } : {}),
      startsAt: { lt: localToUtc(addDays(endDate, 1), 0) ?? new Date(`${endDate}T23:59:59Z`) },
      blockedUntil: { gt: localToUtc(startDate, 0) ?? new Date(`${startDate}T00:00:00Z`) },
      OR: [
        { status: { in: ["CONFIRMED", "PENDING_PAYMENT", "CHECKED_IN"] } },
        { status: "HELD", holdExpiresAt: { gt: new Date() } },
      ],
    },
    select: { id: true, reference: true, startsAt: true, blockedUntil: true, status: true },
    orderBy: { startsAt: "asc" },
  });
  if (!partial) return rows;
  // Partial-day closure: keep only bookings overlapping the closed times on each closed day.
  return rows.filter((r) => {
    for (let d = startDate; d <= endDate; d = addDays(d, 1)) {
      const s0 = localToUtc(d, t.startMin!);
      const e0 = localToUtc(d, t.endMin!) ?? localToUtc(addDays(d, 1), 0);
      if (s0 && e0 && r.startsAt < e0 && r.blockedUntil > s0) return true;
    }
    return false;
  });
}

/** "Doctor ill" (BUG-4.4): list affected bookings per upcoming closure. */
export async function upcomingClosureClashes(actor: Actor) {
  const user = assertCan(actor, "hours.manage");
  const scope = user.role === "DOCTOR" ? (user.doctorId ?? null) : undefined;
  const closures = await listClosures(actor);
  const out: {
    closureId: string;
    /** V-7: false when a doctor may only view (whole-clinic closure). */
    canCancel: boolean;
    label: string;
    appointments: { id: string; reference: string; startsAt: Date; status: string }[];
  }[] = [];
  for (const c of closures) {
    const list = (await closureClashes(c.id, scope)).filter((x) => x.status !== "HELD");
    if (list.length)
      out.push({
        closureId: c.id,
        canCancel: user.role !== "DOCTOR" || c.doctorId === user.doctorId,
        label: `${c.doctor?.name ?? "Whole clinic"} · ${dbDateToStr(c.startDate)}${dbDateToStr(c.endDate) !== dbDateToStr(c.startDate) ? ` to ${dbDateToStr(c.endDate)}` : ""}`,
        appointments: list,
      });
  }
  return out;
}

export async function deleteClosure(actor: Actor, id: string) {
  const user = assertCan(actor, "hours.manage");
  const t = await db.timeOff.findUniqueOrThrow({ where: { id } });
  if (user.role === "DOCTOR" && t.doctorId !== user.doctorId) throw new DomainError("FORBIDDEN");
  await db.$transaction(async (tx) => {
    await tx.timeOff.delete({ where: { id } });
    await audit(tx, actor, "closure.delete", {
      entityType: "TimeOff",
      entityId: id,
      summary: "Removed closure",
    });
  });
  invalidate([TAGS.closures]);
}

// ───────────────────────── Content, FAQs, clinic details, settings ─────────────────────────

export async function getContentBlock(key: ContentKey) {
  const row = await db.contentBlock.findUnique({ where: { key_locale: { key, locale: "en" } } });
  return row?.value ?? null;
}

export async function saveContentBlock(actor: Actor, key: ContentKey, value: unknown) {
  assertCan(actor, "content.manage");
  const parsed = CONTENT_SCHEMAS[key].safeParse(value);
  if (!parsed.success)
    throw new DomainError("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid content");
  const userId = actor.type === "USER" ? actor.user.id : null;
  await db.$transaction(async (tx) => {
    await tx.contentBlock.upsert({
      where: { key_locale: { key, locale: "en" } },
      create: { key, locale: "en", value: parsed.data, updatedById: userId },
      update: { value: parsed.data, updatedById: userId },
    });
    await audit(tx, actor, "content.update", {
      entityType: "ContentBlock",
      entityId: key,
      summary: `Updated website content: ${key}`,
    });
  });
  invalidate([TAGS.contentAll, TAGS.content(key)]);
}

export async function listFaqsAdmin(actor: Actor) {
  assertCan(actor, "content.manage");
  return db.faq.findMany({ orderBy: { sort: "asc" } });
}

export const FaqSchema = z.object({
  question: z.string().trim().min(3).max(300),
  answer: z.string().trim().min(2).max(3000),
  sort: z.coerce.number().int().min(0).max(10_000).default(100),
  active: z.boolean().default(true),
});

export async function saveFaq(actor: Actor, id: string | null, input: z.infer<typeof FaqSchema>) {
  assertCan(actor, "content.manage");
  await db.$transaction(async (tx) => {
    const f = id ? await tx.faq.update({ where: { id }, data: input }) : await tx.faq.create({ data: input });
    await audit(tx, actor, id ? "faq.update" : "faq.create", {
      entityType: "Faq",
      entityId: f.id,
      summary: `${id ? "Updated" : "Added"} FAQ`,
    });
  });
  invalidate([TAGS.faqs]);
}

export async function deleteFaq(actor: Actor, id: string) {
  assertCan(actor, "content.manage");
  await db.$transaction(async (tx) => {
    await tx.faq.delete({ where: { id } });
    await audit(tx, actor, "faq.delete", { entityType: "Faq", entityId: id, summary: "Deleted FAQ" });
  });
  invalidate([TAGS.faqs]);
}

export const LocationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  addressLine1: z.string().trim().min(2).max(120),
  addressLine2: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  town: z.string().trim().min(2).max(80),
  eircode: z
    .string()
    .trim()
    .transform(
      (v, ctx) =>
        normaliseEircode(v) ?? (ctx.addIssue({ code: "custom", message: "Enter a valid Eircode" }), z.NEVER),
    ),
  phones: z
    .string()
    .max(200)
    .transform((v) =>
      v
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 4),
    ),
  email: z.string().trim().email(),
  accessibility: z.string().trim().max(2000).default(""),
  googlePlaceId: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || null),
});

export async function getMainLocation() {
  return db.location.findFirstOrThrow({ where: { active: true }, orderBy: { sort: "asc" } });
}

export async function saveLocation(actor: Actor, input: z.infer<typeof LocationSchema>) {
  assertCan(actor, "settings.manage");
  const loc = await getMainLocation();
  await db.$transaction(async (tx) => {
    await tx.location.update({ where: { id: loc.id }, data: input });
    await audit(tx, actor, "settings.location", {
      entityType: "Location",
      entityId: loc.id,
      summary: "Updated clinic details",
    });
  });
  invalidate([TAGS.location]);
}

export async function saveSettings<K extends SettingKey>(actor: Actor, key: K, value: SettingValue<K>) {
  assertCan(actor, "settings.manage");
  const parsed = SETTINGS[key].safeParse(value);
  if (!parsed.success)
    throw new DomainError("VALIDATION", parsed.error.issues[0]?.message ?? "Invalid settings");
  await db.$transaction(async (tx) => {
    await setSetting(
      tx,
      key,
      parsed.data as SettingValue<K>,
      actor.type === "USER" ? actor.user.id : undefined,
    );
    await audit(tx, actor, "settings.update", {
      entityType: "Setting",
      entityId: key,
      summary: `Updated ${key} settings`,
    });
  });
  invalidate([TAGS.settings, ...(key === "reviews" ? [TAGS.reviews] : [])]);
}
