/**
 * Seed body shared by the CLI seed (prisma/seed.ts) and the client-demo embedded database
 * (src/server/infra/demoDb.ts). Idempotent: existing rows are left as edited in admin.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { PrismaClient, Prisma } from "../../src/generated/prisma/client";
import { CATEGORIES, FAQS, SERVICES } from "./catalogue";
import { applyDublinUpdate, DUBLIN_ACCESSIBILITY } from "./dublin-update";
import { irishPublicHolidays } from "../../src/lib/irishHolidays";
import { DraftFileSchema, draftToContent } from "../../src/lib/schemas/questionnaire";
import { DEFAULT_TEMPLATES, type TemplateKind } from "../../src/lib/emailTemplates";
import { CONTENT_DEFAULTS, type ContentKey } from "../../src/lib/content";

export interface SeedOptions {
  /** Auto-publish questionnaire v1 (marked "seed, not clinically approved"). */
  publish: boolean;
  require2fa: boolean;
  /** Questionnaire draft file under prisma/seed/data. */
  questionnaireFile?: string;
  owner: {
    email: string;
    username: string | null;
    password?: string;
    name: string;
    weakAllowed: boolean;
    /** Live deployments: create the owner once, then never reset the password on later deploys. */
    createOnly?: boolean;
  };
  googlePlaceId?: string;
  ga4Id?: string;
  log?: (...args: unknown[]) => void;
}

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

const dataFile = (name: string) => readFileSync(join(process.cwd(), "prisma", "seed", "data", name), "utf8");

export async function runSeed(db: PrismaClient, opts: SeedOptions): Promise<void> {
  const PUBLISH = opts.publish;
  const REQUIRE_2FA = opts.require2fa;
  const log = opts.log ?? console.log;
  const serviceContent = JSON.parse(dataFile("service-content.json")) as Record<
    string,
    { body: string; faqs: { q: string; a: string }[] }
  >;
  // ── Location ──
  const location = await db.location.upsert({
    where: { slug: "waterford" },
    update: {},
    create: {
      slug: "waterford",
      name: "Royal Medics Clinic",
      // Dublin premises still being agreed (client, 21 Dec 2026): the admin adds the full address and
      // Eircode once known; until then pages show "Dublin" and hide directions.
      addressLine1: "Clinic address to be confirmed",
      addressLine2: null,
      town: "Dublin",
      county: "Co. Dublin",
      eircode: "",
      phones: ["051 876531", "051 844138"],
      email: "info@royalclinicmedics.ie",
      lat: null,
      lng: null,
      googlePlaceId: opts.googlePlaceId || null,
      accessibility: DUBLIN_ACCESSIBILITY,
    },
  });

  // ── Settings (create only if missing) ──
  const settings: Record<string, Prisma.InputJsonValue> = {
    booking: {},
    policies: {},
    clinical: {},
    seo: {},
    reviews: { placeId: opts.googlePlaceId ?? "", profileUrl: "" },
    security: { require2fa: REQUIRE_2FA },
    analytics: { ga4Id: opts.ga4Id ?? "" },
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
  // Client content (WhatsApp, 17 Dec 2026): the STD/STI Clinic is 45 minutes, €250. Databases seeded
  // before then still hold the placeholder row. Change each field only while it still holds the old
  // seed value, so nothing an admin has edited is overwritten.
  const sti = await db.service.findUnique({ where: { slug: "sti-screening" } });
  if (sti) {
    const data: Prisma.ServiceUpdateInput = {};
    if (sti.name === "STI Screening") data.name = "STD/STI Clinic";
    if (sti.priceText === "Contact us") data.priceText = "€250";
    if (sti.durationMin === 20) data.durationMin = 45;
    if (sti.shortDescription === "Confidential sexual health check, with or without symptoms.")
      data.shortDescription =
        "Full STI screening with blood tests and swabs, examination and treatment if needed.";
    const oldWhat =
      "A short private conversation, then urine, swabs (often self-taken) and blood tests as needed. Treatment or referral if a result is positive.";
    const newWhat =
      "A private conversation with a doctor, then blood tests and swab tests as part of a full STI screen. If needed, the doctor examines you and provides prompt treatment, without any waiting time. Prescriptions are included.";
    let body = sti.body.replace(oldWhat, newWhat);
    body = body.replace("### How long\n\n15–20 minutes.", "### How long\n\nAbout 45 minutes.");
    if (body !== sti.body) data.body = body;
    if (Object.keys(data).length) await db.service.update({ where: { id: sti.id }, data });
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
    // Consultant clinics are not linked to the GP: each consultant is added on the Doctors page.
    if (s.category !== "care" && s.category !== "consultants")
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
  // (After the FAQ/content/template creates below, older databases are brought up to date.)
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

  await applyDublinUpdate(db, log);

  // ── Questionnaires from the draft file ──
  const draft = DraftFileSchema.parse(
    JSON.parse(dataFile(opts.questionnaireFile ?? "questionnaires-draft.json")),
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
  const email = opts.owner.email.toLowerCase();
  const username = opts.owner.username?.trim().toLowerCase() || null;
  let password = opts.owner.password;
  if (password && password.length < 12 && !opts.owner.weakAllowed)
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
        name: opts.owner.name,
        role: "OWNER",
        doctorId: doctor.id,
        passwordHash: await bcrypt.hash(password, 12),
      },
    });
    log(`Owner user created: ${email}${username ? ` (username ${username})` : ""}`);
    if (generated) log(`Initial owner password (shown once, change it after first sign-in): ${password}`);
  } else if (opts.owner.createOnly) {
    log(`Owner user already exists, left as is: ${existing.email}`);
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
    log(`Owner user updated from SEED_OWNER_* settings: ${existing.email}`);
  }

  const counts = {
    services: await db.service.count(),
    questionnaires: await db.questionnaire.count(),
    versions: await db.questionnaireVersion.count(),
    faqs: await db.faq.count(),
  };
  log(
    "Seed complete:",
    counts,
    PUBLISH ? "(questionnaires auto-published, not clinically approved)" : "(questionnaires left as DRAFT)",
  );
}
