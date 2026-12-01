/**
 * Seed: production-safe base data (location, doctor, services, hours, FAQs, content,
 * templates, questionnaires, owner user). Idempotent: existing rows are left as edited
 * in admin; only missing rows are created. Questionnaires get a new version only
 * when the draft file content changed.
 *
 * Run: npm run db:seed  (reads .env.local then .env)
 */
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ path: ".env", quiet: true });

import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { CATEGORIES, FAQS, SERVICES } from "./seed/catalogue";
import { irishPublicHolidays } from "../src/lib/irishHolidays";
import { DraftFileSchema, draftToContent } from "../src/lib/schemas/questionnaire";
import { DEFAULT_TEMPLATES, type TemplateKind } from "../src/lib/emailTemplates";
import { CONTENT_DEFAULTS, type ContentKey } from "../src/lib/content";

const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DIRECT_URL ??
      process.env.DATABASE_URL ??
      "postgresql://postgres:postgres@127.0.0.1:5433/postgres?sslmode=disable",
  }),
});

const PUBLISH = (process.env.SEED_PUBLISH_QUESTIONNAIRES ?? "true") === "true";
const REQUIRE_2FA = (process.env.SEED_REQUIRE_2FA ?? "true") === "true";
const serviceContent = JSON.parse(readFileSync("prisma/seed/data/service-content.json", "utf8")) as Record<
  string,
  { body: string; faqs: { q: string; a: string }[] }
>;

/** Key-order-independent JSON (jsonb reorders keys). */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`)
      .join(",")}}`;
  return JSON.stringify(v ?? null);
}

async function main() {
  // ── Location ──
  const location = await db.location.upsert({
    where: { slug: "waterford" },
    update: {},
    create: {
      slug: "waterford",
      name: "Royal Medics Clinic",
      addressLine1: "First Floor, above Careline Pharmacy",
      addressLine2: "29 Barronstrand Street",
      town: "Waterford",
      county: "Co. Waterford",
      eircode: "X91 W68E",
      phones: ["051 876531", "051 844138"],
      email: "info@royalclinicmedics.ie",
      lat: 52.2603,
      lng: -7.1105,
      googlePlaceId: process.env.GOOGLE_PLACE_ID || null,
      accessibility:
        "We are on the first floor, above Careline Pharmacy, on pedestrianised Barronstrand Street in the city centre. Access is by stairs. If you need help with access, please phone before your visit and we will make arrangements. Nearest parking: city centre car parks (Bachelors Walk, The Quay).",
    },
  });

  // ── Settings (create only if missing) ──
  const settings: Record<string, Prisma.InputJsonValue> = {
    booking: {},
    policies: {},
    clinical: {},
    seo: {},
    reviews: { placeId: process.env.GOOGLE_PLACE_ID ?? "", profileUrl: "" },
    security: { require2fa: REQUIRE_2FA },
    analytics: { ga4Id: process.env.NEXT_PUBLIC_GA4_ID ?? "" },
  };
  for (const [key, value] of Object.entries(settings))
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value } });

  // ── Doctor ──
  const doctor = await db.doctor.upsert({
    where: { slug: "dr-khalid-siddig" },
    update: {},
    create: {
      slug: "dr-khalid-siddig",
      name: "Dr Khalid Siddig",
      title: "General Practitioner",
      qualifications: "MB BCh BAO · MRCGP · MICGP · DCH",
      imcNumber: null, // Medical Council reg. no. to be supplied by the clinic (launch blocker)
      bio: "An experienced General Practitioner with over a decade of practice, combining clinical excellence with a compassionate, patient-first approach.",
      expertise: ["Chronic disease management", "Preventative medicine", "Paediatric care", "Women's health"],
      yearsExperience: 10,
    },
  });

  // ── Categories + services ──
  const catIds = new Map<string, string>();
  for (const c of CATEGORIES) {
    const row = await db.serviceCategory.upsert({ where: { slug: c.slug }, update: {}, create: { ...c } });
    catIds.set(c.slug, row.id);
  }
  let sort = 0;
  for (const s of SERVICES) {
    sort += 10;
    const content = serviceContent[s.slug];
    const row = await db.service.upsert({
      where: { slug: s.slug },
      update: {},
      create: {
        slug: s.slug,
        name: s.name,
        categoryId: catIds.get(s.category) ?? null,
        shortDescription: s.short,
        body: content?.body ?? "",
        faqs: content?.faqs.length ? content.faqs : undefined,
        highlights: s.highlights ?? [],
        durationMin: s.durationMin ?? 15,
        priceCents: s.priceCents ?? null,
        priceText: s.priceText ?? null,
        paymentMode: s.paymentMode ?? "BOTH",
        channels: s.channels ?? ["IN_PERSON"],
        bookableOnline: s.bookable ?? false,
        showOnPrices: s.showOnPrices ?? true,
        requiresGeneralQuestionnaire: s.requiresGeneral ?? true,
        eligibilityNote: s.eligibilityNote ?? null,
        preVisitInstructions: s.preVisit ?? null,
        seoTitle: s.seoTitle ?? null,
        sort,
      },
    });
    // Every clinical service is linked to the doctor so the admin can switch on online booking later.
    if (s.category !== "care")
      await db.doctorService.upsert({
        where: { doctorId_serviceId: { doctorId: doctor.id, serviceId: row.id } },
        update: {},
        create: { doctorId: doctor.id, serviceId: row.id },
      });
  }

  // ── Hours: pilot Fri + Sat evening clinics to 22:00 (start 18:00 placeholder, editable) ──
  if ((await db.weeklyHours.count()) === 0) {
    const rows = [5, 6].flatMap((weekday) => [
      { locationId: location.id, doctorId: doctor.id, weekday, startMin: 18 * 60, endMin: 22 * 60 },
      { locationId: location.id, doctorId: null, weekday, startMin: 18 * 60, endMin: 22 * 60 },
    ]);
    await db.weeklyHours.createMany({ data: rows });
  }

  // ── Irish public holidays as whole-clinic closures (this year and next; idempotent) ──
  {
    const today = new Date().toISOString().slice(0, 10);
    const y = Number(today.slice(0, 4));
    for (const h of [...irishPublicHolidays(y), ...irishPublicHolidays(y + 1)]) {
      if (h.date < today) continue;
      const day = new Date(h.date + "T00:00:00Z");
      if (await db.timeOff.findFirst({ where: { doctorId: null, startDate: day } })) continue;
      await db.timeOff.create({
        data: { startDate: day, endDate: day, reason: "Bank holiday: " + h.name, showOnSite: true },
      });
    }
  }

  // ── FAQs, content blocks, templates ──
  if ((await db.faq.count()) === 0)
    await db.faq.createMany({
      data: FAQS.map(([question, answer], i) => ({ question, answer, sort: i * 10 })),
    });
  for (const key of Object.keys(CONTENT_DEFAULTS) as ContentKey[])
    await db.contentBlock.upsert({
      where: { key_locale: { key, locale: "en" } },
      update: {},
      create: { key, locale: "en", value: CONTENT_DEFAULTS[key] },
    });
  for (const kind of Object.keys(DEFAULT_TEMPLATES) as TemplateKind[])
    await db.messageTemplate.upsert({
      where: { kind_channel_locale: { kind, channel: "EMAIL", locale: "en" } },
      update: {},
      create: { kind, channel: "EMAIL", locale: "en", ...DEFAULT_TEMPLATES[kind] },
    });

  // ── Questionnaires from the draft file ──
  const draft = DraftFileSchema.parse(
    JSON.parse(readFileSync("prisma/seed/data/questionnaires-draft.json", "utf8")),
  );
  const services = await db.service.findMany({ select: { id: true, slug: true } });
  const bySlug = new Map(services.map((s) => [s.slug, s.id]));
  let qSort = 0;
  for (const q of draft.questionnaires) {
    qSort += 10;
    const content = draftToContent(q);
    const isGeneral = q.general === true || q.serviceKeys.includes("*");
    const questionnaire = await db.questionnaire.upsert({
      where: { key: q.key },
      update: {},
      create: {
        key: q.key,
        title: q.title,
        description:
          "DRAFT WORDING – clinic to approve. Patient intake to help the doctor prepare; not a diagnosis or triage tool.",
        isGeneral,
        sort: qSort,
      },
    });
    const latest = await db.questionnaireVersion.findFirst({
      where: { questionnaireId: questionnaire.id, locale: "en" },
      orderBy: { version: "desc" },
    });
    if (!latest || stable(latest.snapshot) !== stable(content)) {
      const version = (latest?.version ?? 0) + 1;
      if (PUBLISH && latest?.status === "PUBLISHED")
        await db.questionnaireVersion.update({ where: { id: latest.id }, data: { status: "RETIRED" } });
      await db.questionnaireVersion.create({
        data: {
          questionnaireId: questionnaire.id,
          version,
          locale: "en",
          status: PUBLISH ? "PUBLISHED" : "DRAFT",
          publishedAt: PUBLISH ? new Date() : null,
          snapshot: content,
          sections: {
            create: content.sections.map((s, si) => ({
              title: s.title,
              description: s.description,
              sort: si,
              questions: {
                create: s.questions.map((qq, qi) => ({
                  key: qq.key,
                  type: qq.type,
                  label: qq.label,
                  helpText: qq.helpText ?? null,
                  required: qq.required,
                  options: qq.options ? (qq.options as Prisma.InputJsonValue) : undefined,
                  showIf: qq.showIf ? (qq.showIf as Prisma.InputJsonValue) : undefined,
                  redFlag: qq.redFlag ? (qq.redFlag as Prisma.InputJsonValue) : undefined,
                  minValue: qq.minValue ?? null,
                  maxValue: qq.maxValue ?? null,
                  accept: qq.accept,
                  multiple: qq.multiple,
                  maxSizeMb: qq.maxSizeMb ?? null,
                  sort: qi,
                })),
              },
            })),
          },
        },
      });
    }
    if (!isGeneral)
      for (const slug of q.serviceKeys) {
        const serviceId = bySlug.get(slug);
        if (!serviceId) throw new Error(`Questionnaire ${q.key}: unknown service key "${slug}"`);
        await db.serviceQuestionnaire.upsert({
          where: { serviceId_questionnaireId: { serviceId, questionnaireId: questionnaire.id } },
          update: {},
          create: { serviceId, questionnaireId: questionnaire.id },
        });
      }
  }

  // ── Owner user (Dr Khalid), linked to his Doctor row ──
  // Re-running the seed applies SEED_OWNER_USERNAME / SEED_OWNER_PASSWORD to the existing owner.
  const email = (process.env.SEED_OWNER_EMAIL ?? "owner@example.test").toLowerCase();
  const username = process.env.SEED_OWNER_USERNAME?.trim().toLowerCase() || null;
  const production = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  const weakAllowed = !production && process.env.DEV_ALLOW_WEAK_PASSWORDS === "true";
  let password = process.env.SEED_OWNER_PASSWORD;
  if (password && password.length < 12 && !weakAllowed)
    throw new Error(
      "SEED_OWNER_PASSWORD must be at least 12 characters (weak passwords are allowed only locally with DEV_ALLOW_WEAK_PASSWORDS=true).",
    );
  const existing = await db.user.findFirst({
    where: { OR: [{ email }, ...(username ? [{ username }] : [])] },
  });
  if (!existing) {
    let generated = false;
    if (!password) {
      password = randomBytes(18).toString("base64url");
      generated = true;
    }
    await db.user.create({
      data: {
        email,
        username,
        name: process.env.SEED_OWNER_NAME ?? "Dr Khalid Siddig",
        role: "OWNER",
        doctorId: doctor.id,
        passwordHash: await bcrypt.hash(password, 12),
      },
    });
    console.log(`Owner user created: ${email}${username ? ` (username ${username})` : ""}`);
    if (generated)
      console.log(`Initial owner password (shown once, change it after first sign-in): ${password}`);
  } else if (password || username) {
    await db.user.update({
      where: { id: existing.id },
      data: {
        ...(username ? { username } : {}),
        ...(password
          ? { passwordHash: await bcrypt.hash(password, 12), failedLoginCount: 0, lockedUntil: null }
          : {}),
        active: true,
      },
    });
    console.log(`Owner user updated from SEED_OWNER_* settings: ${existing.email}`);
  }

  const counts = {
    services: await db.service.count(),
    questionnaires: await db.questionnaire.count(),
    versions: await db.questionnaireVersion.count(),
    faqs: await db.faq.count(),
  };
  console.log(
    "Seed complete:",
    counts,
    PUBLISH ? "(questionnaires auto-published, not clinically approved)" : "(questionnaires left as DRAFT)",
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => void db.$disconnect());
