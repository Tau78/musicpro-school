import type { SchoolClosure } from "./lessons-settings";

const ROME = "Europe/Rome";

export function dateInRome(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ROME,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

export function isoDow(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const js = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return js === 0 ? 7 : js;
}

export function firstDateOnDow(from: string, dow: number): string {
  const delta = (dow - isoDow(from) + 7) % 7;
  return addDays(from, delta);
}

export function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}

export function romeDateTimeToUtcIso(date: string, minuteOfDay: number): string {
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: ROME,
    timeZoneName: "shortOffset",
  });
  const parts = formatter.formatToParts(new Date(guess));
  const offsetPart =
    parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = offsetPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  let offsetMinutes = 0;
  if (match) {
    const sign = match[1] === "+" ? 1 : -1;
    offsetMinutes = sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
  }
  return new Date(guess - offsetMinutes * 60_000).toISOString();
}

export function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function dateOverlapsClosure(date: string, closure: SchoolClosure): boolean {
  if (closure.repeatsYearly) {
    const monthDay = date.slice(5);
    const startMd = closure.startsOn.slice(5);
    const endMd = closure.endsOn.slice(5);
    if (startMd <= endMd) {
      return monthDay >= startMd && monthDay <= endMd;
    }
    return monthDay >= startMd || monthDay <= endMd;
  }
  return date >= closure.startsOn && date <= closure.endsOn;
}

export function isSchoolClosed(date: string, closures: SchoolClosure[]): boolean {
  return closures.some((closure) => dateOverlapsClosure(date, closure));
}

export function* weeklyDates(
  from: string,
  dow: number,
  until: string,
): Generator<string> {
  if (from > until) return;
  let cursor = firstDateOnDow(from, dow);
  while (cursor <= until) {
    yield cursor;
    cursor = addDays(cursor, 7);
  }
}