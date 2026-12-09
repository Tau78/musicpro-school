import {
  getAppSettingValue,
  romeToday,
  upsertAppSetting,
  type Database,
} from "@musicpro/database";
import type { SupabaseClient } from "@supabase/supabase-js";

import { syncLastMinuteForDay } from "@/lib/last-minute/sync-last-minute-day";

export const LAST_MINUTE_OFFERS_SYNC_AT_KEY = "last_minute_offers_sync_at";

const DEBOUNCE_MS = 10 * 60 * 1000;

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

/** Best-effort sync prima del caricamento chip (debounce DB, no digest). */
export async function syncLastMinuteSupplyForOffersIfStale(
  service: SupabaseClient<Database>,
  now = new Date(),
): Promise<void> {
  const raw = await getAppSettingValue(service, LAST_MINUTE_OFFERS_SYNC_AT_KEY);
  if (raw) {
    const last = Date.parse(raw);
    if (Number.isFinite(last) && now.getTime() - last < DEBOUNCE_MS) {
      return;
    }
  }

  const dayRome = romeToday();
  const tomorrowRome = addRomeCalendarDay(dayRome, 1);
  const syncOpts = {
    runDigest: false,
    cancelIfNotOperational: false,
    includeDynamicSlots: true,
    now,
  } as const;

  await syncLastMinuteForDay(service, dayRome, syncOpts);
  await syncLastMinuteForDay(service, tomorrowRome, syncOpts);

  await upsertAppSetting(
    service,
    LAST_MINUTE_OFFERS_SYNC_AT_KEY,
    now.toISOString(),
    "Ultimo sync offerte last minute (debounce GET /api/prenotazioni/last-minute-offers).",
  );
}