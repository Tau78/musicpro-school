import {
  addBookingCalendarDays,
  BOOKING_TIMEZONE,
} from "@musicpro/database";

import type { LastMinuteQuickPick } from "@/lib/booking/load-last-minute-quick-picks";

function romeNoonUtc(dateRome: string): Date {
  const [y, m, d] = dateRome.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

/** Es. «giovedì 10 Dicembre» (mese con iniziale maiuscola). */
export function lastMinuteChipDayLabel(dateRome: string): string {
  const parts = new Intl.DateTimeFormat("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(romeNoonUtc(dateRome));

  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const monthRaw = parts.find((p) => p.type === "month")?.value ?? "";
  const month =
    monthRaw.length > 0
      ? monthRaw.charAt(0).toUpperCase() + monthRaw.slice(1)
      : monthRaw;

  return `${weekday} ${day} ${month}`.trim();
}

/**
 * Riga orario/data sulla chip: stasera solo fascia; giorni futuri con «Domani …» o data.
 */
export function lastMinuteChipScheduleLine(
  pick: LastMinuteQuickPick,
  todayRome: string,
): string {
  const { label: timeLabel, date } = pick;
  if (date === todayRome) {
    return timeLabel;
  }
  const dayLabel = lastMinuteChipDayLabel(date);
  if (date === addBookingCalendarDays(todayRome, 1)) {
    return `Domani ${dayLabel} · ${timeLabel}`;
  }
  return `${dayLabel} · ${timeLabel}`;
}