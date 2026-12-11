import { giftFiscalYear } from "./config";

export function romeCalendarParts(now = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = formatter.formatToParts(now);
  const read = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: read("year"), month: read("month"), day: read("day") };
}

/** Fine campagna: 31 gennaio dell'anno successivo all'anno quota (es. quota 2027 → 31/01/2028). */
export function giftCampaignScheduleMaxDate(): Date {
  const fy = giftFiscalYear();
  return new Date(Date.UTC(fy + 1, 0, 31, 22, 59, 59));
}

export function startOfTodayRomeUtc(): Date {
  const { year, month, day } = romeCalendarParts();
  // Mezzanotte Roma ≈ UTC-1 (inverno) — sufficiente per min-date wizard
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
}

/** YYYY-MM-DD del calendario Europe/Rome, offset giorni da oggi (1 = domani). */
export function romeLocalDateStringOffset(
  daysFromToday: number,
  now = new Date(),
): string {
  const { year, month, day } = romeCalendarParts(now);
  const d = new Date(Date.UTC(year, month - 1, day + daysFromToday));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function parseBeneficiaryNotifyAt(
  raw: unknown,
): { ok: true; iso: string } | { ok: false; message: string } {
  const text = String(raw ?? "").trim();
  if (!text) {
    return { ok: false, message: "Scegli quando inviare l'email al destinatario." };
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, message: "Data non valida." };
  }
  const min = startOfTodayRomeUtc();
  const max = giftCampaignScheduleMaxDate();
  if (parsed < min) {
    return { ok: false, message: "La data deve essere oggi o nel futuro." };
  }
  if (parsed > max) {
    return { ok: false, message: "Data oltre il termine della campagna." };
  }
  return { ok: true, iso: parsed.toISOString() };
}

export function formatScheduleDateItalian(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}