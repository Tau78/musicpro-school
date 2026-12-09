import { type Database, romeToday } from "@musicpro/database";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { sendLastMinuteExpoPushIfNeeded } from "@/lib/last-minute/send-last-minute-expo-push";
import { syncLastMinuteForDay } from "@/lib/last-minute/sync-last-minute-day";
import { publishSchoolLastMinuteDigestStories } from "@/lib/queue-school-lm-story-to-eventi";

export const runtime = "nodejs";

function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return false;
  return request.headers.get("authorization") === `Bearer ${cronSecret}`;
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

/** Ogni 15 min in fascia serata UTC: campagne su buchi liberati + digest IG se cambiato. */
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato" },
      { status: 401 },
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { success: false, message: "Config Supabase mancante" },
      { status: 500 },
    );
  }

  const service = createClient<Database>(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date();
  const dayRome = romeToday();
  const tomorrowRome = addRomeCalendarDay(dayRome, 1);

  try {
    const todayResult = await syncLastMinuteForDay(service, dayRome, {
      runDigest: false,
      cancelIfNotOperational: false,
      includeDynamicSlots: true,
      now,
    });
    const tomorrowResult = await syncLastMinuteForDay(service, tomorrowRome, {
      runDigest: false,
      cancelIfNotOperational: false,
      includeDynamicSlots: true,
      now,
    });

    const digest = await publishSchoolLastMinuteDigestStories(service);
    const push = await sendLastMinuteExpoPushIfNeeded(service, now);

    return NextResponse.json({
      success: true,
      dayRome,
      today: {
        phase1Created: todayResult.phase1Created,
        candidates: todayResult.candidates,
        skipped: todayResult.skipped,
        reason: todayResult.reason,
      },
      tomorrow: {
        phase1Created: tomorrowResult.phase1Created,
        candidates: tomorrowResult.candidates,
      },
      digest,
      push,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Cron last minute serale fallito";
    return NextResponse.json(
      { success: false, message: message.slice(0, 500) },
      { status: 500 },
    );
  }
}