import type { TimeSlot } from "@musicpro/database";

export type BookingFlexMinutes = 30 | 60 | 120 | 0;

const ROME = "Europe/Rome";

function romeParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ROME,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  return {
    dateKey: `${pick("year")}-${pick("month")}-${pick("day")}`,
    hour: Number(pick("hour")),
    minute: Number(pick("minute")),
  };
}

export function parsePreferredTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

export function slotStartMinutesOnDate(startAt: string, date: string): number | null {
  const { dateKey, hour, minute } = romeParts(startAt);
  if (dateKey !== date) return null;
  return hour * 60 + minute;
}

/** Slot liberi nel giorno, eventualmente filtrati per vicinanza all'orario desiderato. */
export function filterSlotsByFlex(
  slots: TimeSlot[],
  date: string,
  preferredTime: string,
  flexMinutes: BookingFlexMinutes,
): TimeSlot[] {
  const available = slots.filter((slot) => slot.available);
  if (flexMinutes === 0) return available;

  const preferred = parsePreferredTimeToMinutes(preferredTime);
  if (preferred == null) return available;

  return available.filter((slot) => {
    const start = slotStartMinutesOnDate(slot.startAt, date);
    if (start == null) return false;
    return Math.abs(start - preferred) <= flexMinutes;
  });
}

export function pickClosestSlot(
  slots: TimeSlot[],
  date: string,
  preferredTime: string,
): TimeSlot | null {
  const preferred = parsePreferredTimeToMinutes(preferredTime);
  if (preferred == null || slots.length === 0) return slots[0] ?? null;

  let best: TimeSlot | null = null;
  let bestDelta = Number.POSITIVE_INFINITY;

  for (const slot of slots) {
    const start = slotStartMinutesOnDate(slot.startAt, date);
    if (start == null) continue;
    const delta = Math.abs(start - preferred);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = slot;
    }
  }

  return best;
}

export function roomAvailabilityHint(
  matching: TimeSlot[],
  date: string,
  preferredTime: string,
  flexMinutes: BookingFlexMinutes,
): string {
  if (matching.length === 0) {
    return flexMinutes === 0
      ? "Occupata oggi"
      : "Nessuna fascia in quella finestra";
  }
  if (matching.length === 1) {
    return `Libera: ${matching[0]!.label}`;
  }
  const closest = pickClosestSlot(matching, date, preferredTime);
  if (flexMinutes === 0) {
    return `${matching.length} fasce libere oggi`;
  }
  if (closest) {
    return `${matching.length} fasce · più vicina ${closest.label}`;
  }
  return `${matching.length} fasce libere`;
}