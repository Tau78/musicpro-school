import { romeLocalWallClockToUtcIso } from "./rome-wall-clock.ts";

/** Orario pubblicazione digest storie LM su Eventi (pranzo Roma). */
export const LAST_MINUTE_DIGEST_LUNCH_HOUR_ROME = 12;
export const LAST_MINUTE_DIGEST_LUNCH_MINUTE_ROME = 0;

export type LastMinuteDigestPublishOptions = {
  /** true se lo slot digest di quel giorno era già accodato (hash cambiato → ripubblica subito dopo pranzo). */
  revision?: boolean;
};

/**
 * Prossima pubblicazione IG per il giorno promo `dayRome`.
 * Prima del pranzo di quel giorno → 12:00 Europe/Rome. Dopo pranzo: revisione digest → ~2 min; prima accodatura → mezzogiorno (publish immediato lato Eventi).
 */
export function lastMinuteDigestPublishAtUtc(
  dayRome: string,
  now = new Date(),
  options?: LastMinuteDigestPublishOptions,
): string {
  const lunchIso = romeLocalWallClockToUtcIso(
    dayRome,
    LAST_MINUTE_DIGEST_LUNCH_HOUR_ROME,
    LAST_MINUTE_DIGEST_LUNCH_MINUTE_ROME,
  );
  const lunchMs = Date.parse(lunchIso);
  const soonMs = now.getTime() + 2 * 60 * 1000;
  if (Number.isFinite(lunchMs) && lunchMs > now.getTime()) {
    return new Date(lunchMs).toISOString();
  }
  if (options?.revision) {
    return new Date(soonMs).toISOString();
  }
  return new Date(lunchMs).toISOString();
}