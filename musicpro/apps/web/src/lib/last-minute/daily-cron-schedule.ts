/** Il giro giornaliero last minute parte alle 12:00 Europe/Rome. */
export const LAST_MINUTE_DAILY_START_HOUR_ROME = 12;

/** Giorno Roma (`YYYY-MM-DD`) dell’ultimo cron giornaliero completato. */
export const LAST_MINUTE_DAILY_CRON_DAY_KEY = "last_minute_daily_cron_day";

export function romeHour(now = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return Number(hour);
}

/** Senza `force`, il cron giornaliero aspetta le 12:00 Roma. */
export function isLastMinuteDailyCronDue(
  now: Date,
  force: boolean,
): boolean {
  if (force) return true;
  return romeHour(now) >= LAST_MINUTE_DAILY_START_HOUR_ROME;
}
