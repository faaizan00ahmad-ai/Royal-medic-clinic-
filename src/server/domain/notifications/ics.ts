import "server-only";

/** iCalendar (.ics) for an appointment: UTC times, address, manage link, no health data. */
export function buildIcs(
  a: {
    id: string;
    startsAt: Date;
    endsAt: Date;
    serviceName: string;
    reference: string;
    location: {
      name: string;
      addressLine1: string;
      addressLine2: string | null;
      town: string;
      eircode: string;
    };
  },
  manageLink: string,
): string {
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const escTxt = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const loc = [
    a.location.name,
    a.location.addressLine1,
    a.location.addressLine2,
    `${a.location.town} ${a.location.eircode}`,
  ]
    .filter(Boolean)
    .join(", ");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Royal Medics//Booking//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${a.id}@royalmedics`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(a.startsAt)}`,
    `DTEND:${fmt(a.endsAt)}`,
    `SUMMARY:${escTxt(`Royal Medics appointment (${a.reference})`)}`,
    `LOCATION:${escTxt(loc)}`,
    `DESCRIPTION:${escTxt(`${a.serviceName}. Manage or cancel: ${manageLink}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Appointment reminder",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}
