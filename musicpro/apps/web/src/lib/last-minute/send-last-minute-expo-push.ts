import {
  type Database,
  getAppSettingValue,
  hoursUntilSlotStart,
  LAST_MINUTE_PHASE2_HOURS,
  listExpoPushTokensForMembers,
  romeCalendarDay,
  romeToday,
  sendExpoPushMessages,
  upsertAppSetting,
} from "@musicpro/database";
import type { SupabaseClient } from "@supabase/supabase-js";

const PUSH_FINGERPRINT_KEY = "last_minute_push_fingerprint";

type SchoolClient = SupabaseClient<Database>;

function tomorrowRome(todayRome: string): string {
  const [y, m, d] = todayRome.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(utcNoon);
}

/** Push Expo: solo urgenza (stasera o phase2 entro 12h). Best-effort, dedup fingerprint. */
export async function sendLastMinuteExpoPushIfNeeded(
  service: SchoolClient,
  now = new Date(),
): Promise<{ sent: boolean; reason?: string }> {
  const today = romeToday();
  const tomorrow = tomorrowRome(today);
  const horizonIso = new Date(
    now.getTime() + 48 * 60 * 60 * 1000,
  ).toISOString();

  const { data: campaigns, error } = await service
    .from("last_minute_campaigns")
    .select("id, start_at, phase")
    .in("phase", ["phase1", "phase2"])
    .gt("start_at", now.toISOString())
    .lte("start_at", horizonIso);

  if (error) {
    return { sent: false, reason: error.message };
  }

  const urgent = (campaigns ?? []).filter((c) => {
    const day = romeCalendarDay(c.start_at as string);
    if (day === today) return true;
    if (c.phase === "phase2") {
      const hours = hoursUntilSlotStart(c.start_at as string, now);
      return hours > 0 && hours <= LAST_MINUTE_PHASE2_HOURS;
    }
    return false;
  });

  if (urgent.length === 0) {
    return { sent: false, reason: "no_urgent_campaigns" };
  }

  const fingerprint = urgent
    .map((c) => `${c.id}:${c.phase}`)
    .sort()
    .join("|");
  const prev = (await getAppSettingValue(service, PUSH_FINGERPRINT_KEY))?.trim();
  if (prev === fingerprint) {
    return { sent: false, reason: "unchanged" };
  }

  const { data: blockedRows } = await service
    .from("member_last_minute_eligibility")
    .select("member_id")
    .gt("price_blocked_until", now.toISOString());

  const blocked = new Set(
    (blockedRows ?? []).map((r) => r.member_id as string),
  );

  const { data: tokenMembers } = await service
    .from("member_expo_push_tokens")
    .select("member_id");

  const eligibleIds = [
    ...new Set((tokenMembers ?? []).map((r) => r.member_id as string)),
  ].filter((id) => !blocked.has(id));

  const tokens = await listExpoPushTokensForMembers(service, eligibleIds);
  if (tokens.length === 0) {
    return { sent: false, reason: "no_tokens" };
  }

  const hasTonight = urgent.some(
    (c) => romeCalendarDay(c.start_at as string) === today,
  );
  const title = hasTonight ? "Last minute stasera" : "Last minute in scadenza";
  const body = hasTonight
    ? "Sale libere in serata con sconto in app — apri Prenotazioni."
    : "Promo last minute in scadenza: apri Prenotazioni.";

  await sendExpoPushMessages(tokens, {
    title,
    body,
    data: { screen: "prenotazioni" },
  });

  await upsertAppSetting(service, PUSH_FINGERPRINT_KEY, fingerprint);
  return { sent: true };
}