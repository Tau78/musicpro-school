import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getRomeDayBoundsUtc,
  getRomeMinutesFromMidnight,
  type TimeSlot,
} from "./bookings";
import type { SettingsMutationResult } from "./settings";
import { upsertAppSetting } from "./settings";
import type { Database } from "./types/database";

import {
  DEFAULT_LAST_MINUTE_PRODUCT_SETTINGS,
  type LastMinuteProductSettings,
} from "./last-minute-settings";
import {
  isLastMinuteDayEnabled,
  isSlotOpenForLastMinute,
  sameInstant,
} from "./last-minute-slot";

export {
  isLastMinuteDayEnabled,
  isSlotOpenForLastMinute,
  sameInstant,
};

export const OPERATIONAL_WEEK_SCHEDULE_KEY = "booking_operational_week_schedule";

/** Badge + prezzo LM in wizard: da questa soglia prima dell'inizio slot. */
export const LAST_MINUTE_PHASE1_HOURS = 48;
/** Cron avanza campagna a phase2 da questa soglia (stesso sconto già da phase1). */
export const LAST_MINUTE_PHASE2_HOURS = 12;

/** Default retrocompat (oggi / massimo). */
export const LAST_MINUTE_DEFAULT_DISCOUNT_PERCENT = 30;

/** Tre fasce: giorno Roma slot vs oggi / domani / entro 48h. */
export const LAST_MINUTE_DISCOUNT_TODAY_PERCENT = 30;
export const LAST_MINUTE_DISCOUNT_TOMORROW_PERCENT = 15;
export const LAST_MINUTE_DISCOUNT_LATER_PERCENT = 10;

/** Durata blocco LM commerciale (di solito = default_duration_minutes sala). */
export const LAST_MINUTE_ANCHOR_DURATION_MINUTES = 120;
/** Buco LM più corto dell’anchor (es. 22:30–24:00) se prenotabile e ≥ questo minimo. */
export const LAST_MINUTE_TAIL_MIN_MINUTES = 30;

export type LastMinuteCampaignPhase =
  | "phase1"
  | "phase2"
  | "filled"
  | "cancelled";

export type WeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface OperationalDaySchedule {
  enabled: boolean;
  bandStart: string;
  bandEnd: string;
  approvalMinHoursOperational: number;
  autoConfirmMinHoursOperational: number;
}

export type OperationalWeekSchedule = Record<WeekdayKey, OperationalDaySchedule>;

export interface LastMinuteCampaign {
  id: string;
  room_id: string;
  start_at: string;
  end_at: string;
  phase: LastMinuteCampaignPhase;
  phase1_started_at: string | null;
  phase2_started_at: string | null;
  filled_at: string | null;
  created_at: string;
}

export interface LastMinuteSlotOffer {
  phase: 1 | 2;
  finalPriceEur?: number;
  campaignId?: string;
  /** Presente solo se il prezzo promo è applicabile per questo associato. */
  discountPercent?: number;
}

export type AvailabilitySlotWithLastMinute = TimeSlot & {
  lastMinute?: LastMinuteSlotOffer;
};

const WEEKDAY_KEYS: WeekdayKey[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

type LastMinuteClient = SupabaseClient<Database>;

function defaultOperationalDay(bandStart = "18:00"): OperationalDaySchedule {
  return {
    enabled: false,
    bandStart,
    bandEnd: "00:30",
    approvalMinHoursOperational: 0,
    autoConfirmMinHoursOperational: 0,
  };
}

export function defaultOperationalWeekSchedule(): OperationalWeekSchedule {
  return {
    mon: defaultOperationalDay("18:00"),
    tue: defaultOperationalDay("18:00"),
    wed: defaultOperationalDay("18:00"),
    thu: defaultOperationalDay("18:00"),
    fri: defaultOperationalDay("18:00"),
    // Weekend: fascia operativa più ampia (pomeriggio incluso).
    sat: defaultOperationalDay("16:00"),
    sun: defaultOperationalDay("16:00"),
  };
}

function parseTimeLabel(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!/^\d{1,2}:\d{2}$/.test(trimmed)) return fallback;
  const [h, m] = trimmed.split(":").map(Number);
  if (h < 0 || h > 24 || m < 0 || m > 59) return fallback;
  if (h === 24 && m !== 0) return fallback;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseNonNegativeInt(value: unknown, fallback: number): number {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? parseInt(value, 10)
        : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

function normalizeOperationalDay(raw: unknown): OperationalDaySchedule {
  const base = defaultOperationalDay();
  if (!raw || typeof raw !== "object") return base;
  const row = raw as Record<string, unknown>;
  return {
    enabled: row.enabled === true,
    bandStart: parseTimeLabel(row.bandStart, base.bandStart),
    bandEnd: parseTimeLabel(row.bandEnd, base.bandEnd),
    approvalMinHoursOperational: parseNonNegativeInt(
      row.approvalMinHoursOperational,
      base.approvalMinHoursOperational,
    ),
    autoConfirmMinHoursOperational: parseNonNegativeInt(
      row.autoConfirmMinHoursOperational,
      base.autoConfirmMinHoursOperational,
    ),
  };
}

/** Parse JSON from `app_settings.booking_operational_week_schedule` with defaults. */
export function parseOperationalWeekScheduleJson(
  raw: string | null | undefined,
): OperationalWeekSchedule {
  const schedule = defaultOperationalWeekSchedule();
  if (!raw?.trim()) return schedule;

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const key of WEEKDAY_KEYS) {
      if (parsed[key] != null) {
        schedule[key] = normalizeOperationalDay(parsed[key]);
      }
    }
  } catch {
    return schedule;
  }

  return schedule;
}

export async function getOperationalWeekSchedule(
  client: LastMinuteClient,
): Promise<OperationalWeekSchedule> {
  const { data, error } = await client
    .from("app_settings")
    .select("value")
    .eq("key", OPERATIONAL_WEEK_SCHEDULE_KEY)
    .maybeSingle();

  if (error) {
    throw new Error(
      `Impossibile caricare calendario serata operativa: ${error.message}`,
    );
  }

  return parseOperationalWeekScheduleJson(data?.value ?? null);
}

export function validateOperationalWeekSchedule(
  schedule: OperationalWeekSchedule,
): SettingsMutationResult {
  for (const key of WEEKDAY_KEYS) {
    const row = schedule[key];
    const startParts = row.bandStart.split(":").map(Number);
    const endParts = row.bandEnd.split(":").map(Number);
    if (startParts.length !== 2 || endParts.length !== 2) {
      return { success: false, errorMessage: "Orario fascia non valido." };
    }
    const startMin = startParts[0] * 60 + startParts[1];
    const endMin = operationalBandEndMinutes(row.bandEnd, row.bandStart);
    if (row.enabled && endMin <= startMin) {
      return {
        success: false,
        errorMessage: "La fine fascia deve essere dopo l'inizio.",
      };
    }
  }
  return { success: true };
}

export async function updateOperationalWeekSchedule(
  client: LastMinuteClient,
  schedule: OperationalWeekSchedule,
): Promise<SettingsMutationResult> {
  const validation = validateOperationalWeekSchedule(schedule);
  if (!validation.success) return validation;

  return upsertAppSetting(
    client,
    OPERATIONAL_WEEK_SCHEDULE_KEY,
    JSON.stringify(schedule),
    "Fasce serata operativa e soglie last minute per giorno (JSON).",
  );
}

export async function listRecentLastMinuteCampaigns(
  client: LastMinuteClient,
  limit = 5,
): Promise<LastMinuteCampaign[]> {
  const { data, error } = await client
    .from("last_minute_campaigns")
    .select(
      "id, room_id, start_at, end_at, phase, phase1_started_at, phase2_started_at, filled_at, created_at",
    )
    .in("phase", ["phase1", "phase2"])
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    if (isMissingRelation(error)) return [];
    return [];
  }

  return (data ?? []) as LastMinuteCampaign[];
}

function isMissingRelation(error: { message?: string; code?: string }): boolean {
  const message = `${error.code ?? ""} ${error.message ?? ""}`;
  return (
    /last_minute_campaigns|member_last_minute_eligibility/i.test(message) &&
    /schema cache|does not exist|Could not find|PGRST205/i.test(message)
  );
}

export async function isMemberPriceEligible(
  client: LastMinuteClient,
  memberId: string | null | undefined,
): Promise<boolean> {
  if (!memberId) return false;

  const { data, error } = await client
    .from("member_last_minute_eligibility")
    .select("price_blocked_until")
    .eq("member_id", memberId)
    .maybeSingle();

  if (error) {
    if (isMissingRelation(error)) return true;
    throw new Error(
      `Impossibile verificare eleggibilità last minute: ${error.message}`,
    );
  }

  if (!data?.price_blocked_until) return true;

  const blockedUntil = Date.parse(data.price_blocked_until);
  if (!Number.isFinite(blockedUntil)) return true;
  return blockedUntil <= Date.now();
}

export async function getActiveCampaignsForRoomDate(
  client: LastMinuteClient,
  roomId: string,
  dateRome: string,
): Promise<LastMinuteCampaign[]> {
  const { startUtc, endUtc } = getRomeDayBoundsUtc(dateRome);

  const { data, error } = await client
    .from("last_minute_campaigns")
    .select(
      "id, room_id, start_at, end_at, phase, phase1_started_at, phase2_started_at, filled_at, created_at",
    )
    .eq("room_id", roomId)
    .in("phase", ["phase1", "phase2"])
    .gte("start_at", startUtc)
    .lt("start_at", endUtc);

  if (error) {
    if (isMissingRelation(error)) return [];
    throw new Error(
      `Impossibile caricare campagne last minute: ${error.message}`,
    );
  }

  return (data ?? []) as LastMinuteCampaign[];
}

export function computeLastMinuteFinalPriceEur(basePriceEur: number): number {
  return computeLastMinuteFinalPriceEurWithPercent(
    basePriceEur,
    LAST_MINUTE_DEFAULT_DISCOUNT_PERCENT,
  );
}

export function computeLastMinuteFinalPriceEurWithPercent(
  basePriceEur: number,
  discountPercent: number,
): number {
  if (!Number.isFinite(basePriceEur) || basePriceEur <= 0) {
    return basePriceEur;
  }
  if (!Number.isFinite(discountPercent) || discountPercent <= 0) {
    return basePriceEur;
  }
  const factor = 1 - discountPercent / 100;
  return Math.round(basePriceEur * factor * 100) / 100;
}

function addRomeCalendarDay(dayRome: string, delta: number): string {
  const [y, m, d] = dayRome.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d + delta, 12, 0, 0));
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(utcNoon);
}

function hhmmToMinutes(hhmm: string): number {
  if (hhmm === "24:00") return 24 * 60;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Fine fascia sul giorno prenotazione; `00:30` dopo serata → 24×60+30. */
export function operationalBandEndMinutes(
  bandEnd: string,
  bandStart: string,
): number {
  const startMin = hhmmToMinutes(bandStart);
  if (bandEnd === "24:00") return 24 * 60;
  const endMin = hhmmToMinutes(bandEnd);
  if (endMin <= startMin) return endMin + 24 * 60;
  return endMin;
}

/** Allinea `booking_start_in_operational_band` senza round-trip RPC. */
export function isBookingStartInOperationalBand(
  startAtIso: string,
  dayRome: string,
  schedule: OperationalWeekSchedule,
): boolean {
  if (romeCalendarDay(startAtIso) !== dayRome) return false;
  if (!isLastMinuteDayEnabled(schedule, dayRome)) return false;

  const dayKey = romeWeekdayKeyForInstant(`${dayRome}T12:00:00.000Z`);
  const day = schedule[dayKey];
  if (!day?.enabled) return false;

  const bandStart = hhmmToMinutes(day.bandStart);
  const bandEnd = operationalBandEndMinutes(day.bandEnd, day.bandStart);
  const startMin = getRomeMinutesFromMidnight(startAtIso);
  if (!Number.isFinite(startMin)) return false;

  return startMin >= bandStart && startMin < bandEnd;
}

export function romeCalendarDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export type LastMinuteOccupancyWindow = {
  startAt: string;
  endAt: string;
};

function localEndMinutesOnDay(endAtIso: string, dayRome: string): number {
  const endDay = romeCalendarDay(endAtIso);
  if (endDay > dayRome) {
    return 24 * 60 + getRomeMinutesFromMidnight(endAtIso);
  }
  if (endDay < dayRome) return 0;
  return getRomeMinutesFromMidnight(endAtIso);
}

/**
 * Finestra reale coperta da prenotazioni confirmed che toccano la fascia operativa.
 * Le promo LM devono stare DENTRO questa finestra (non aprire 22–24 se in sede c’è solo 16–20).
 */
export function computeOccupancyWindow(
  dayRome: string,
  schedule: OperationalWeekSchedule,
  bookings: Array<{ startAt: string; endAt: string }>,
): LastMinuteOccupancyWindow | null {
  if (!isLastMinuteDayEnabled(schedule, dayRome)) return null;
  const { startUtc } = getRomeDayBoundsUtc(dayRome);
  const dayKey = romeWeekdayKeyForInstant(`${dayRome}T12:00:00.000Z`);
  const day = schedule[dayKey];
  const bandStart = hhmmToMinutes(day.bandStart);
  const bandEnd = operationalBandEndMinutes(day.bandEnd, day.bandStart);

  let startAt: string | null = null;
  let endAt: string | null = null;
  let startMs = Number.POSITIVE_INFINITY;
  let endMs = 0;

  for (const booking of bookings) {
    const bStart = Date.parse(booking.startAt);
    const bEnd = Date.parse(booking.endAt);
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd) || bEnd <= bStart) {
      continue;
    }
    if (romeCalendarDay(booking.startAt) !== dayRome && romeCalendarDay(booking.endAt) !== dayRome) {
      const dayStart = Date.parse(startUtc);
      const dayEnd = dayStart + 24 * 60 * 60 * 1000;
      if (bEnd <= dayStart || bStart >= dayEnd) continue;
    }
    const startMin = getRomeMinutesFromMidnight(booking.startAt);
    const endMin = localEndMinutesOnDay(booking.endAt, dayRome);
    if (!(startMin < bandEnd && endMin > bandStart)) continue;
    if (bStart < startMs) {
      startMs = bStart;
      startAt = booking.startAt;
    }
    if (bEnd > endMs) {
      endMs = bEnd;
      endAt = booking.endAt;
    }
  }

  if (!startAt || !endAt) return null;
  return { startAt, endAt };
}

export function isSlotInsideOccupancyWindow(
  startAtIso: string,
  endAtIso: string,
  window: LastMinuteOccupancyWindow,
): boolean {
  const start = Date.parse(startAtIso);
  const end = Date.parse(endAtIso);
  const from = Date.parse(window.startAt);
  const to = Date.parse(window.endAt);
  if (![start, end, from, to].every(Number.isFinite)) return false;
  return start >= from && end <= to;
}

export async function getLastMinuteOccupancyWindow(
  client: LastMinuteClient,
  dayRome: string,
): Promise<LastMinuteOccupancyWindow | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayRome)) return null;
  const schedule = await getOperationalWeekSchedule(client);
  if (!isLastMinuteDayEnabled(schedule, dayRome)) return null;

  const { startUtc, endUtc } = getRomeDayBoundsUtc(dayRome);
  const { data, error } = await client
    .from("bookings")
    .select("start_at, end_at")
    .eq("status", "confirmed")
    .lt("start_at", endUtc)
    .gt("end_at", startUtc);

  if (error) {
    throw new Error(`Impossibile caricare occupazione LM: ${error.message}`);
  }

  return computeOccupancyWindow(
    dayRome,
    schedule,
    (data ?? []).map((row) => ({
      startAt: row.start_at as string,
      endAt: row.end_at as string,
    })),
  );
}

const ROME_WEEKDAY_TO_KEY: Record<string, WeekdayKey> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

export function romeWeekdayKeyForInstant(startAtIso: string): WeekdayKey {
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    weekday: "short",
  }).format(new Date(startAtIso));
  return ROME_WEEKDAY_TO_KEY[label] ?? "mon";
}

function romeWeekdayKeyFromDate(dayRome: string): WeekdayKey {
  const [y, m, d] = dayRome.split("-").map(Number);
  return romeWeekdayKeyForInstant(
    new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toISOString(),
  );
}

/** Ora locale Europe/Rome su un giorno `YYYY-MM-DD` → ISO UTC. */
export function romeLocalWallClockToUtcIso(
  date: string,
  hour: number,
  minute: number,
): string {
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    timeZoneName: "shortOffset",
  });

  const parts = formatter.formatToParts(new Date(guess));
  const offsetPart = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";

  const match = offsetPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  let offsetMinutes = 0;

  if (match) {
    const sign = match[1] === "+" ? 1 : -1;
    const hours = Number(match[2]);
    const minutes = Number(match[3] ?? 0);
    offsetMinutes = sign * (hours * 60 + minutes);
  }

  const utcMs = guess - offsetMinutes * 60_000;
  return new Date(utcMs).toISOString();
}

const lmRomeLocalToUtcIso = romeLocalWallClockToUtcIso;

/** Orario pubblicazione digest storie LM su Eventi (pranzo Roma). */
export const LAST_MINUTE_DIGEST_LUNCH_HOUR_ROME = 12;
export const LAST_MINUTE_DIGEST_LUNCH_MINUTE_ROME = 0;

/**
 * Prossima pubblicazione IG per il giorno promo `dayRome`.
 * Se il pranzo di quel giorno non è ancora passato → mezzogiorno Roma; altrimenti tra ~2 min (aggiornamento).
 */
export function lastMinuteDigestPublishAtUtc(
  dayRome: string,
  now = new Date(),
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
  return new Date(soonMs).toISOString();
}

/** Fascia serata intera (es. 20:00–24:00) per LM su giorni futuri senza prenotazioni serali. */
export function getOperationalBandWindow(
  dayRome: string,
  schedule: OperationalWeekSchedule,
): LastMinuteOccupancyWindow | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayRome)) return null;
  if (!isLastMinuteDayEnabled(schedule, dayRome)) return null;

  const dayKey = romeWeekdayKeyFromDate(dayRome);
  const day = schedule[dayKey];
  if (!day?.enabled) return null;

  const [startH, startM] = day.bandStart.split(":").map(Number);
  const startAt = lmRomeLocalToUtcIso(dayRome, startH, startM);

  const endTotalMin = operationalBandEndMinutes(day.bandEnd, day.bandStart);
  let endAt: string;
  if (endTotalMin >= 24 * 60) {
    const overflow = endTotalMin - 24 * 60;
    endAt = lmRomeLocalToUtcIso(
      addRomeCalendarDay(dayRome, 1),
      Math.floor(overflow / 60),
      overflow % 60,
    );
  } else {
    const [endH, endM] = day.bandEnd.split(":").map(Number);
    endAt = lmRomeLocalToUtcIso(dayRome, endH, endM);
  }

  return { startAt, endAt };
}

/**
 * Inizio slot allineato alla griglia LM nella fascia operativa (es. 20:00 e 22:00, non 21:00).
 */
export function isLastMinuteAnchorStart(
  startAtIso: string,
  schedule: OperationalWeekSchedule,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
): boolean {
  const dayKey = romeWeekdayKeyForInstant(startAtIso);
  const day = schedule[dayKey];
  if (!day?.enabled) return false;

  const bandStart = hhmmToMinutes(day.bandStart);
  const bandEnd = operationalBandEndMinutes(day.bandEnd, day.bandStart);
  const startMin = getRomeMinutesFromMidnight(startAtIso);
  if (!Number.isFinite(startMin)) return false;
  if (startMin < bandStart || startMin + anchorDurationMinutes > bandEnd) {
    return false;
  }
  return (startMin - bandStart) % anchorDurationMinutes === 0;
}

/** Slot esatto da anchorDuration (per cron campagne). */
export function isLastMinuteAnchorSlot(
  startAtIso: string,
  endAtIso: string,
  schedule: OperationalWeekSchedule,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
): boolean {
  const startMs = Date.parse(startAtIso);
  const endMs = Date.parse(endAtIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
  const slotMinutes = (endMs - startMs) / 60_000;
  if (slotMinutes !== anchorDurationMinutes) return false;
  return isLastMinuteAnchorStart(startAtIso, schedule, anchorDurationMinutes);
}

/**
 * Slot liberato fuori griglia anchor (es. fine prenotazione 20:30) ma prenotabile in fascia serata.
 * Il sync serale / post-cancellazione crea campagne anche su questi buchi.
 */
export function isLastMinuteDynamicSlot(
  startAtIso: string,
  endAtIso: string,
  schedule: OperationalWeekSchedule,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
): boolean {
  if (isLastMinuteAnchorSlot(startAtIso, endAtIso, schedule, anchorDurationMinutes)) {
    return false;
  }

  const startMs = Date.parse(startAtIso);
  const endMs = Date.parse(endAtIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return false;
  }

  const slotMinutes = (endMs - startMs) / 60_000;
  if (slotMinutes < anchorDurationMinutes) return false;

  return isLastMinuteSlotWithinOperationalBand(
    startAtIso,
    endAtIso,
    schedule,
  );
}

/**
 * Slot in fascia serata ma più corto dell’anchor (prezzo proporzionato all’intero buco).
 */
export function isLastMinuteTailSlot(
  startAtIso: string,
  endAtIso: string,
  schedule: OperationalWeekSchedule,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
): boolean {
  if (isLastMinuteAnchorSlot(startAtIso, endAtIso, schedule, anchorDurationMinutes)) {
    return false;
  }

  const startMs = Date.parse(startAtIso);
  const endMs = Date.parse(endAtIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return false;
  }

  const slotMinutes = (endMs - startMs) / 60_000;
  if (slotMinutes >= anchorDurationMinutes) return false;
  if (slotMinutes < LAST_MINUTE_TAIL_MIN_MINUTES) return false;

  return isLastMinuteSlotWithinOperationalBand(
    startAtIso,
    endAtIso,
    schedule,
  );
}

function isLastMinuteSlotWithinOperationalBand(
  startAtIso: string,
  endAtIso: string,
  schedule: OperationalWeekSchedule,
): boolean {
  const dayKey = romeWeekdayKeyForInstant(startAtIso);
  const day = schedule[dayKey];
  if (!day?.enabled) return false;

  const bandStart = hhmmToMinutes(day.bandStart);
  const bandEnd = operationalBandEndMinutes(day.bandEnd, day.bandStart);
  const startMin = getRomeMinutesFromMidnight(startAtIso);
  if (!Number.isFinite(startMin)) return false;

  const dayRome = romeCalendarDay(startAtIso);
  const endMin = localEndMinutesOnDay(endAtIso, dayRome);
  if (startMin < bandStart || endMin > bandEnd) return false;

  return true;
}

/** Fine campagna LM (blocco anchor) per uno start — allinea enrichAvailabilitySlots. */
export function lastMinuteCampaignEndAt(
  startAtIso: string,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
): string {
  return new Date(
    Date.parse(startAtIso) + anchorDurationMinutes * 60_000,
  ).toISOString();
}

/**
 * Prezzo totale con LM sulle prime `anchorDurationMinutes` e listino sul resto (es. 3h = 2h scontate + 1h piena).
 */
export function computeLastMinuteTotalPriceEur(
  slotPriceEur: number,
  slotDurationMinutes: number,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
  discountPercent: number = LAST_MINUTE_DEFAULT_DISCOUNT_PERCENT,
): number {
  return computeLastMinuteTotalPriceEurWithPercent(
    slotPriceEur,
    slotDurationMinutes,
    anchorDurationMinutes,
    discountPercent,
  );
}

export function computeLastMinuteTotalPriceEurWithPercent(
  slotPriceEur: number,
  slotDurationMinutes: number,
  anchorDurationMinutes: number,
  discountPercent: number,
): number {
  if (!Number.isFinite(slotPriceEur) || slotPriceEur <= 0) {
    return slotPriceEur;
  }
  if (
    !Number.isFinite(slotDurationMinutes) ||
    slotDurationMinutes <= anchorDurationMinutes
  ) {
    return computeLastMinuteFinalPriceEurWithPercent(
      slotPriceEur,
      discountPercent,
    );
  }
  const anchorPortion =
    Math.round(
      (slotPriceEur * (anchorDurationMinutes / slotDurationMinutes)) * 100,
    ) / 100;
  const remainder = Math.round((slotPriceEur - anchorPortion) * 100) / 100;
  return (
    Math.round(
      (computeLastMinuteFinalPriceEurWithPercent(anchorPortion, discountPercent) +
        remainder) *
        100,
    ) / 100
  );
}

function anchorBlockEndIso(
  startAtIso: string,
  anchorDurationMinutes: number,
): string {
  return new Date(
    Date.parse(startAtIso) + anchorDurationMinutes * 60_000,
  ).toISOString();
}

function findCampaignForSlot(
  campaigns: LastMinuteCampaign[],
  slot: Pick<TimeSlot, "startAt" | "endAt">,
  anchorDurationMinutes: number = LAST_MINUTE_ANCHOR_DURATION_MINUTES,
): LastMinuteCampaign | null {
  const anchorEnd = anchorBlockEndIso(slot.startAt, anchorDurationMinutes);

  for (const campaign of campaigns) {
    if (!sameInstant(campaign.start_at, slot.startAt)) continue;
    if (sameInstant(campaign.end_at, slot.endAt)) return campaign;
    if (sameInstant(campaign.end_at, anchorEnd)) return campaign;
  }
  return null;
}

export type EnrichLastMinuteOptions = {
  operationalSchedule?: OperationalWeekSchedule;
  anchorDurationMinutes?: number;
  /** Chip/badge LM anche in cooldown: senza `finalPriceEur` né percentuale. */
  showLastMinuteWithoutPromo?: boolean;
  productSettings?: LastMinuteProductSettings;
};

export function hoursUntilSlotStart(slotStartIso: string, now: Date): number {
  const startMs = Date.parse(slotStartIso);
  if (!Number.isFinite(startMs)) return Number.POSITIVE_INFINITY;
  return (startMs - now.getTime()) / 3_600_000;
}

/** True when slot start is within the last-minute communication window (≤48h). */
export function isWithinLastMinuteWindow(
  slotStartIso: string,
  now: Date = new Date(),
): boolean {
  const hours = hoursUntilSlotStart(slotStartIso, now);
  return hours > 0 && hours <= LAST_MINUTE_PHASE1_HOURS;
}

/** Sconto LM per urgenza (fasce giorno Roma). */
export function lastMinuteDiscountPercentForSlotStart(
  slotStartIso: string,
  now: Date = new Date(),
  settings: LastMinuteProductSettings = DEFAULT_LAST_MINUTE_PRODUCT_SETTINGS,
): number {
  if (!isWithinLastMinuteWindow(slotStartIso, now)) return 0;

  const todayRome = romeCalendarDay(now.toISOString());
  const slotDay = romeCalendarDay(slotStartIso);
  if (slotDay === todayRome) return settings.discountTodayPercent;
  if (slotDay === addRomeCalendarDay(todayRome, 1)) {
    return settings.discountTomorrowPercent;
  }
  return settings.discountLaterPercent;
}

/**
 * Enrich availability slots with last-minute badge / promo price.
 * Con `showLastMinuteWithoutPromo`, in cooldown si vede il LM ma senza sconto.
 */
type SlotWithOptionalLm = TimeSlot & { lastMinute?: LastMinuteSlotOffer };

function withoutLastMinute<T extends SlotWithOptionalLm>(slot: T): T {
  const copy = { ...slot };
  delete copy.lastMinute;
  return copy;
}

export function enrichAvailabilitySlots<T extends TimeSlot>(
  slots: T[],
  campaigns: LastMinuteCampaign[],
  memberPriceEligible: boolean,
  now: Date = new Date(),
  options?: EnrichLastMinuteOptions,
): Array<T & { lastMinute?: LastMinuteSlotOffer }> {
  const anchorDuration =
    options?.anchorDurationMinutes ?? LAST_MINUTE_ANCHOR_DURATION_MINUTES;
  const showWithoutPromo = options?.showLastMinuteWithoutPromo === true;

  if (!memberPriceEligible && !showWithoutPromo) {
    return slots.map((slot) => withoutLastMinute(slot as SlotWithOptionalLm) as T);
  }

  return slots.map((slot) => {
    if (!slot.available) {
      return withoutLastMinute(slot as SlotWithOptionalLm) as T;
    }

    const campaign = findCampaignForSlot(campaigns, slot, anchorDuration);
    if (!campaign || !isWithinLastMinuteWindow(slot.startAt, now)) {
      return withoutLastMinute(slot as SlotWithOptionalLm) as T;
    }

    const slotDurationMinutes =
      (Date.parse(slot.endAt) - Date.parse(slot.startAt)) / 60_000;

    if (campaign.phase === "phase1" || campaign.phase === "phase2") {
      const offer: LastMinuteSlotOffer = {
        phase: campaign.phase === "phase2" ? 2 : 1,
        campaignId: campaign.id,
      };
      if (memberPriceEligible && slot.priceEur != null) {
        const discountPercent = lastMinuteDiscountPercentForSlotStart(
          slot.startAt,
          now,
          options?.productSettings,
        );
        offer.discountPercent = discountPercent;
        offer.finalPriceEur = computeLastMinuteTotalPriceEurWithPercent(
          slot.priceEur,
          slotDurationMinutes,
          anchorDuration,
          discountPercent,
        );
      }
      return { ...slot, lastMinute: offer };
    }

    return withoutLastMinute(slot as SlotWithOptionalLm) as T;
  });
}
