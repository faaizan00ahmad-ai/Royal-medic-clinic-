/**
 * Diary overlap check: active appointments of the same doctor whose blocked times overlap.
 * Booking code prevents new overlaps; this flags any that exist (for example test data from
 * before BUG-4.2, or a manual staff override) so reception notices them.
 */
const ACTIVE = new Set(["CONFIRMED", "PENDING_PAYMENT", "CHECKED_IN"]);

export function findOverlaps(
  list: {
    id: string;
    reference: string;
    doctorId: string;
    status: string;
    startsAt: Date;
    blockedUntil: Date;
  }[],
): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const active = list.filter((a) => ACTIVE.has(a.status)).sort((a, b) => +a.startsAt - +b.startsAt);
  for (let i = 0; i < active.length; i++)
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]!;
      const b = active[j]!;
      if (b.startsAt >= a.blockedUntil) break;
      if (a.doctorId !== b.doctorId) continue;
      out.set(a.id, [...(out.get(a.id) ?? []), b.reference]);
      out.set(b.id, [...(out.get(b.id) ?? []), a.reference]);
    }
  return out;
}
