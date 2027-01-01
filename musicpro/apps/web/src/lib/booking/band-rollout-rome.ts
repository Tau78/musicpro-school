import { romeCalendarParts } from "../regalo-musica/rome-schedule";

/** Gennaio 2027: allineamento Band facoltativo (Europe/Rome). */
export function isBandAlignmentJanuaryRome(now = new Date()): boolean {
  const { year, month } = romeCalendarParts(now);
  return year === 2027 && month === 1;
}

/** Dal 1 febbraio 2027 (Europe/Rome): modalità gruppo / PROVI obbligatoria. */
export function isBandBookingMandatoryRome(now = new Date()): boolean {
  const { year, month, day } = romeCalendarParts(now);
  if (year > 2027) return true;
  if (year < 2027) return false;
  if (month > 2) return true;
  if (month === 2 && day >= 1) return true;
  return false;
}