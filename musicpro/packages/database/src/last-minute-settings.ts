import type { SupabaseClient } from "@supabase/supabase-js";

import { getAppSettingValue, upsertAppSetting } from "./settings";
import type { Database } from "./types/database";

export const LAST_MINUTE_PRODUCT_SETTINGS_KEY = "last_minute_product_settings";

export type LastMinuteProductSettings = {
  discountTodayPercent: number;
  discountTomorrowPercent: number;
  discountLaterPercent: number;
  cooldownDays: number;
  chipMaxTonight: number;
  chipMaxUpcoming: number;
};

export const DEFAULT_LAST_MINUTE_PRODUCT_SETTINGS: LastMinuteProductSettings = {
  discountTodayPercent: 30,
  discountTomorrowPercent: 15,
  discountLaterPercent: 10,
  cooldownDays: 14,
  chipMaxTonight: 6,
  chipMaxUpcoming: 6,
};

function clampPercent(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 90) return fallback;
  return Math.round(n);
}

function clampPositiveInt(value: unknown, fallback: number, max = 90): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(max, Math.round(n));
}

export function parseLastMinuteProductSettings(
  raw: string | null | undefined,
): LastMinuteProductSettings {
  const base = DEFAULT_LAST_MINUTE_PRODUCT_SETTINGS;
  if (!raw?.trim()) return { ...base };
  try {
    const parsed = JSON.parse(raw) as Partial<LastMinuteProductSettings>;
    return {
      discountTodayPercent: clampPercent(
        parsed.discountTodayPercent,
        base.discountTodayPercent,
      ),
      discountTomorrowPercent: clampPercent(
        parsed.discountTomorrowPercent,
        base.discountTomorrowPercent,
      ),
      discountLaterPercent: clampPercent(
        parsed.discountLaterPercent,
        base.discountLaterPercent,
      ),
      cooldownDays: clampPositiveInt(parsed.cooldownDays, base.cooldownDays, 365),
      chipMaxTonight: clampPositiveInt(
        parsed.chipMaxTonight,
        base.chipMaxTonight,
        24,
      ),
      chipMaxUpcoming: clampPositiveInt(
        parsed.chipMaxUpcoming,
        base.chipMaxUpcoming,
        24,
      ),
    };
  } catch {
    return { ...base };
  }
}

export async function getLastMinuteProductSettings(
  client: SupabaseClient<Database>,
): Promise<LastMinuteProductSettings> {
  const raw = await getAppSettingValue(client, LAST_MINUTE_PRODUCT_SETTINGS_KEY);
  return parseLastMinuteProductSettings(raw);
}

export async function upsertLastMinuteProductSettings(
  client: SupabaseClient<Database>,
  settings: LastMinuteProductSettings,
): Promise<void> {
  const normalized = parseLastMinuteProductSettings(JSON.stringify(settings));
  const result = await upsertAppSetting(
    client,
    LAST_MINUTE_PRODUCT_SETTINGS_KEY,
    JSON.stringify(normalized),
    "Regole prodotto last minute (%, cooldown, chip).",
  );
  if (!result.success) {
    throw new Error(result.errorMessage ?? "Impossibile salvare le impostazioni.");
  }
}