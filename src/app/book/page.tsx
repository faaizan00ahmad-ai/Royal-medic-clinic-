import { cookies } from "next/headers";
import { Wizard, type WizardService } from "./Wizard";
import { getContent, getLocation, getServices } from "@/server/domain/content";
import { bookableDoctorsByService } from "@/server/domain/content/booking";
import { findHold } from "@/server/domain/booking";
import { DEVICE_COOKIE, knownPatientSummary } from "@/server/domain/patients";
import { onlinePaymentsEnabled, paymentsAreMocked } from "@/server/domain/payments";
import { getBookingSettings } from "@/server/domain/content/booking";
import { renderMarkdown } from "@/components/site/Markdown";
import { priceLabel } from "@/lib/format";
import { env } from "@/server/infra/env";
import { BookingChooser } from "./BookingChooser";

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
  const e = env();
  const pippo = { web: e.PIPPO_BOOKING_URL, ios: e.PIPPO_IOS_URL, android: e.PIPPO_ANDROID_URL };
  const routes = e.BOOKING_ROUTES;
  // Show the two-route chooser first, unless the patient already picked the website route,
  // is mid-booking (held time, payment return) or followed a "book again" link.
  const midBooking = !!again || !!one("payment") || !!jar.get("rm_hold")?.value;
  if (routes === "pippo" || (routes === "both" && one("route") !== "web" && !midBooking)) {
    const location = await getLocation();
    const params = new URLSearchParams();
    for (const k of ["service", "date", "time"]) {
      const v = one(k);
      if (v) params.set(k, v.slice(0, 200));
    }
    params.set("route", "web");
    return (
      <section className="sec">
        <BookingChooser
          pippo={pippo}
          webHref={routes === "pippo" ? null : `/book?${params.toString()}`}
          clinicPhone={location.phones[0] ?? ""}
        />
      </section>
    );
  }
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
  const online = onlinePaymentsEnabled();
  const list: WizardService[] = services
    .filter((s) => s.bookableOnline && s.priceCents !== null && (doctorsBy[s.id]?.length ?? 0) > 0)
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      durationMin: s.durationMin,
      priceCents: s.priceCents ?? 0,
      priceLabel: priceLabel(s),
      paymentMode: online ? s.paymentMode : ("CLINIC_ONLY" as const),
      eligibilityNote: s.eligibilityNote,
      doctors: doctorsBy[s.id] ?? [],
      phoneOnly: s.channels.includes("PHONE") && !s.channels.includes("IN_PERSON"),
    }));
  const time = one("time");
  return (
    <section className="sec">
      <noscript>
        <p className="alert amber" role="alert">
          Online booking needs JavaScript turned on. You can also book by phone on 051 876531.
        </p>
      </noscript>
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
        pippoUrl={routes === "both" ? pippo.web : undefined}
      />
    </section>
  );
}
