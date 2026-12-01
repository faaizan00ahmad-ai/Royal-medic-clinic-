import { cookies } from "next/headers";
import { Wizard, type WizardService } from "./Wizard";
import { getContent, getLocation, getServices } from "@/server/domain/content";
import { bookableDoctorsByService } from "@/server/domain/content/booking";
import { findHold } from "@/server/domain/booking";
import { DEVICE_COOKIE, knownPatientSummary } from "@/server/domain/patients";
import { paymentsAreMocked } from "@/server/domain/payments";
import { getBookingSettings } from "@/server/domain/content/booking";
import { renderMarkdown } from "@/components/site/Markdown";
import { priceLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const jar = await cookies();
  const again = one("again")?.slice(0, 200);
  const [services, doctorsBy, emergency, intro, location, settings, hold, known] = await Promise.all([
    getServices(),
    bookableDoctorsByService(),
    getContent("booking.emergencyNotice"),
    getContent("booking.questionnaireIntro"),
    getLocation(),
    getBookingSettings(),
    findHold(jar.get("rm_hold")?.value),
    knownPatientSummary(jar.get(DEVICE_COOKIE)?.value, again),
  ]);
  const list: WizardService[] = services
    .filter((s) => s.bookableOnline && s.priceCents !== null && (doctorsBy[s.id]?.length ?? 0) > 0)
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      durationMin: s.durationMin,
      priceCents: s.priceCents ?? 0,
      priceLabel: priceLabel(s),
      paymentMode: s.paymentMode,
      eligibilityNote: s.eligibilityNote,
      doctors: doctorsBy[s.id] ?? [],
      phoneOnly: s.channels.includes("PHONE") && !s.channels.includes("IN_PERSON"),
    }));
  const time = one("time");
  return (
    <section className="sec">
      <Wizard
        services={list}
        initial={{
          service: one("service"),
          date: one("date"),
          time: time && !Number.isNaN(Date.parse(time)) ? new Date(time).toISOString() : undefined,
        }}
        restored={
          hold
            ? {
                expiresAt: hold.holdExpiresAt?.toISOString() ?? new Date().toISOString(),
                startsAt: hold.startsAt.toISOString(),
                doctorName: hold.doctor.name,
                serviceSlug: hold.service.slug,
              }
            : null
        }
        known={known}
        againToken={again && known?.source === "bookAgain" ? again : undefined}
        notice={
          one("payment") === "cancelled"
            ? "Payment was not completed. Your time is still held: you can try again or choose to pay at the clinic."
            : undefined
        }
        emergencyHtml={renderMarkdown(emergency.markdown)}
        introHtml={renderMarkdown(intro.markdown)}
        medicalCardNote={settings.booking.medicalCardNote}
        cancellationText={settings.policies.cancellationText}
        clinicPhone={location.phones[0] ?? ""}
        mocked={paymentsAreMocked()}
      />
    </section>
  );
}
