import {
  type Database,
  getLastMinuteOccupancyWindow,
  getOperationalBandWindow,
  getOperationalWeekSchedule,
  romeToday,
  getRomeDayBoundsUtc,
  getRoomAvailability,
  hoursUntilSlotStart,
  isLastMinuteAnchorSlot,
  isLastMinuteDayEnabled,
  isLastMinuteDynamicSlot,
  isLastMinuteTailSlot,
  isSlotInsideOccupancyWindow,
  isSlotOpenForLastMinute,
  isWithinLastMinuteWindow,
  lastMinuteCampaignEndAt,
  LAST_MINUTE_PHASE2_HOURS,
  LAST_MINUTE_TAIL_MIN_MINUTES,
  SANDBOX_ROOM_SLUG,
} from "@musicpro/database";
import type { SupabaseClient } from "@supabase/supabase-js";

import { romeDayFromIso } from "@/lib/last-minute-digest-story";
import {
  publishSchoolLastMinuteDigestStories,
  type PublishDigestStoriesResult,
} from "@/lib/queue-school-lm-story-to-eventi";

type AvailabilityLmSlot = {
  startAt: string;
  endAt: string;
  available: boolean;
};

function latestBusyEndMsInBand(
  slots: AvailabilityLmSlot[],
  bandStartIso: string,
  bandEndIso: string,
): number {
  const bandStart = Date.parse(bandStartIso);
  const bandEnd = Date.parse(bandEndIso);
  let latest = bandStart;
  for (const slot of slots) {
    if (slot.available) continue;
    const end = Date.parse(slot.endAt);
    const start = Date.parse(slot.startAt);
    if (end <= bandStart || start >= bandEnd) continue;
    if (end > latest) latest = end;
  }
  return latest;
}

function intervalOverlapsBusy(
  slots: AvailabilityLmSlot[],
  gapStartMs: number,
  gapEndMs: number,
): boolean {
  for (const slot of slots) {
    if (slot.available) continue;
    const s = Date.parse(slot.startAt);
    const e = Date.parse(slot.endAt);
    if (e <= gapStartMs || s >= gapEndMs) continue;
    return true;
  }
  return false;
}

export type LastMinuteDaySyncProgress = {
  dayRome: string;
  dayEnabled: boolean;
  operationalActive: boolean;
  roomsScanned: number;
  candidates: number;
  phase1Created: number;
  phase2Advanced: number;
  campaignsCancelled?: number;
  digest?: PublishDigestStoriesResult;
  skipped?: boolean;
  reason?: string;
};

type SchoolClient = SupabaseClient<Database>;

function isMissingLastMinuteSchema(message: string): boolean {
  return /last_minute_campaigns|schema cache|does not exist|Could not find|PGRST205/i.test(
    message,
  );
}

async function slotInOperationalBand(
  service: SchoolClient,
  startAt: string,
  dayRome: string,
): Promise<boolean> {
  const { data, error } = await service.rpc("booking_start_in_operational_band", {
    p_start_at: startAt,
    p_day: dayRome,
  });
  if (error) throw new Error(error.message);
  return data === true;
}

export type SyncLastMinuteDayOptions = {
  /** Accoda/aggiorna digest storie (default true su hook conferma). */
  runDigest?: boolean;
  /** Annulla campagne attive se la sera non è operativa (default false su hook). */
  cancelIfNotOperational?: boolean;
  /** Include buchi fuori griglia anchor (fine prenotazione 20:30, ecc.). */
  includeDynamicSlots?: boolean;
  now?: Date;
};

export async function syncLastMinuteForDay(
  service: SchoolClient,
  dayRome: string,
  options?: SyncLastMinuteDayOptions,
): Promise<LastMinuteDaySyncProgress> {
  const now = options?.now ?? new Date();
  const nowIso = now.toISOString();
  const runDigest = options?.runDigest !== false;
  const cancelIfNotOperational = options?.cancelIfNotOperational === true;
  const includeDynamicSlots = options?.includeDynamicSlots === true;

  const progress: LastMinuteDaySyncProgress = {
    dayRome,
    dayEnabled: false,
    operationalActive: false,
    roomsScanned: 0,
    candidates: 0,
    phase1Created: 0,
    phase2Advanced: 0,
  };

  const operationalSchedule = await getOperationalWeekSchedule(service);
  progress.dayEnabled = isLastMinuteDayEnabled(operationalSchedule, dayRome);

  if (!progress.dayEnabled) {
    progress.skipped = true;
    progress.reason = "weekday_disabled";
    if (runDigest) {
      progress.digest = await publishSchoolLastMinuteDigestStories(service);
    }
    return progress;
  }

  const todayRome = romeToday();
  const isUpcomingLmDay = dayRome > todayRome;

  const occupancy = await getLastMinuteOccupancyWindow(service, dayRome);
  const bandWindow = getOperationalBandWindow(dayRome, operationalSchedule);

  let occupancyWindow: typeof occupancy;
  if (isUpcomingLmDay) {
    // Giorni futuri: tutta la fascia serata (15%/10%), non solo il buco delle prenotazioni diurne.
    occupancyWindow = bandWindow ?? occupancy;
    progress.operationalActive = Boolean(occupancyWindow);
  } else {
    // Oggi: come domani, tutta la fascia serata (non solo dopo la prima confirmed in serata).
    occupancyWindow = bandWindow ?? occupancy;
    progress.operationalActive = progress.dayEnabled && Boolean(occupancyWindow);
  }

  if (
    !progress.operationalActive &&
    cancelIfNotOperational &&
    !isUpcomingLmDay
  ) {
    const { data: cancelledCount, error: cancelError } = await service.rpc(
      "last_minute_cancel_active_for_local_day",
      { p_day: dayRome },
    );
    if (!cancelError && typeof cancelledCount === "number") {
      progress.campaignsCancelled = cancelledCount;
    }
    progress.skipped = true;
    progress.reason = "evening_not_operational";
    if (runDigest) {
      progress.digest = await publishSchoolLastMinuteDigestStories(service);
    }
    return progress;
  }

  if (!progress.operationalActive || !occupancyWindow) {
    progress.skipped = true;
    progress.reason = "evening_not_operational";
    if (runDigest) {
      progress.digest = await publishSchoolLastMinuteDigestStories(service);
    }
    return progress;
  }

  const { data: rooms, error: roomsError } = await service
    .from("rooms")
    .select("id, default_duration_minutes, slug")
    .eq("is_active", true)
    .neq("slug", SANDBOX_ROOM_SLUG);

  if (roomsError) {
    throw new Error(roomsError.message);
  }

  progress.roomsScanned = rooms?.length ?? 0;

  const candidateSlots: Array<{ roomId: string; startAt: string; endAt: string }> =
    [];

  for (const room of rooms ?? []) {
    const roomId = room.id as string;
    const durationMinutes =
      typeof room.default_duration_minutes === "number" &&
      room.default_duration_minutes > 0
        ? room.default_duration_minutes
        : 60;

    let availability;
    try {
      availability = await getRoomAvailability(
        service,
        roomId,
        dayRome,
        durationMinutes,
        { prefetchNeighbors: false },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[lm-sync] availability skip room ${roomId}:`, message);
      continue;
    }

    for (const slot of availability.slots) {
      if (Date.parse(slot.startAt) <= now.getTime()) continue;
      if (!isSlotOpenForLastMinute(slot)) continue;

      const inBand = await slotInOperationalBand(service, slot.startAt, dayRome);
      if (!inBand) continue;
      if (!isSlotInsideOccupancyWindow(slot.startAt, slot.endAt, occupancyWindow)) {
        continue;
      }

      const isAnchor = isLastMinuteAnchorSlot(
        slot.startAt,
        slot.endAt,
        operationalSchedule,
        durationMinutes,
      );
      const isDynamic =
        includeDynamicSlots &&
        isLastMinuteDynamicSlot(
          slot.startAt,
          slot.endAt,
          operationalSchedule,
          durationMinutes,
        );
      const isTail =
        includeDynamicSlots &&
        isLastMinuteTailSlot(
          slot.startAt,
          slot.endAt,
          operationalSchedule,
          durationMinutes,
        );
      if (!isAnchor && !isDynamic && !isTail) continue;
      if (!isWithinLastMinuteWindow(slot.startAt, now)) continue;

      const campaignEndAt = isTail
        ? slot.endAt
        : lastMinuteCampaignEndAt(slot.startAt, durationMinutes);

      candidateSlots.push({
        roomId,
        startAt: slot.startAt,
        endAt: campaignEndAt,
      });
    }

    if (includeDynamicSlots && bandWindow) {
      const gapStartMs = latestBusyEndMsInBand(
        availability.slots,
        bandWindow.startAt,
        bandWindow.endAt,
      );
      const gapEndMs = Date.parse(bandWindow.endAt);
      const gapMinutes = (gapEndMs - gapStartMs) / 60_000;
      if (
        gapMinutes >= LAST_MINUTE_TAIL_MIN_MINUTES &&
        gapMinutes < durationMinutes &&
        gapStartMs > now.getTime() &&
        !intervalOverlapsBusy(availability.slots, gapStartMs, gapEndMs)
      ) {
        const startAt = new Date(gapStartMs).toISOString();
        const endAt = bandWindow.endAt;
        if (
          isLastMinuteTailSlot(
            startAt,
            endAt,
            operationalSchedule,
            durationMinutes,
          ) &&
          isSlotInsideOccupancyWindow(startAt, endAt, occupancyWindow) &&
          isWithinLastMinuteWindow(startAt, now)
        ) {
          const duplicate = candidateSlots.some(
            (c) =>
              c.roomId === roomId &&
              c.startAt === startAt &&
              c.endAt === endAt,
          );
          if (!duplicate) {
            candidateSlots.push({ roomId, startAt, endAt });
          }
        }
      }
    }
  }

  progress.candidates = candidateSlots.length;

  for (const slot of candidateSlots) {
    const { data: existing, error: existingError } = await service
      .from("last_minute_campaigns")
      .select("id")
      .eq("room_id", slot.roomId)
      .eq("start_at", slot.startAt)
      .eq("end_at", slot.endAt)
      .in("phase", ["phase1", "phase2"])
      .maybeSingle();

    if (existingError) {
      if (isMissingLastMinuteSchema(existingError.message)) {
        progress.skipped = true;
        progress.reason = "migration_not_applied";
        return progress;
      }
      throw new Error(existingError.message);
    }

    if (existing?.id) continue;

    const { error: insertError } = await service.from("last_minute_campaigns").insert({
      room_id: slot.roomId,
      start_at: slot.startAt,
      end_at: slot.endAt,
      phase: "phase1",
      phase1_started_at: nowIso,
    });

    if (insertError) {
      if (/duplicate key|last_minute_campaigns_no_active_overlap/i.test(insertError.message)) {
        continue;
      }
      if (isMissingLastMinuteSchema(insertError.message)) {
        progress.skipped = true;
        progress.reason = "migration_not_applied";
        return progress;
      }
      throw new Error(insertError.message);
    }

    progress.phase1Created += 1;
  }

  const { startUtc, endUtc } = getRomeDayBoundsUtc(dayRome);
  const { data: activeForDay, error: activeError } = await service
    .from("last_minute_campaigns")
    .select("id, start_at, end_at")
    .in("phase", ["phase1", "phase2"])
    .gte("start_at", startUtc)
    .lt("start_at", endUtc);

  if (activeError) {
    if (isMissingLastMinuteSchema(activeError.message)) {
      progress.skipped = true;
      progress.reason = "migration_not_applied";
      return progress;
    }
    throw new Error(activeError.message);
  }

  for (const row of activeForDay ?? []) {
    if (
      isSlotInsideOccupancyWindow(
        row.start_at as string,
        row.end_at as string,
        occupancyWindow,
      )
    ) {
      continue;
    }
    const { error: cancelError } = await service
      .from("last_minute_campaigns")
      .update({ phase: "cancelled" })
      .eq("id", row.id)
      .in("phase", ["phase1", "phase2"]);
    if (cancelError) throw new Error(cancelError.message);
    progress.campaignsCancelled = (progress.campaignsCancelled ?? 0) + 1;
  }

  const { data: phase1Rows, error: phase1ListError } = await service
    .from("last_minute_campaigns")
    .select("id, start_at")
    .eq("phase", "phase1");

  if (phase1ListError) {
    if (isMissingLastMinuteSchema(phase1ListError.message)) {
      progress.skipped = true;
      progress.reason = "migration_not_applied";
      return progress;
    }
    throw new Error(phase1ListError.message);
  }

  for (const row of phase1Rows ?? []) {
    const hours = hoursUntilSlotStart(row.start_at as string, now);
    if (hours <= 0 || hours > LAST_MINUTE_PHASE2_HOURS) continue;

    const { data: updated, error: advanceError } = await service
      .from("last_minute_campaigns")
      .update({
        phase: "phase2",
        phase2_started_at: nowIso,
      })
      .eq("id", row.id)
      .eq("phase", "phase1")
      .select("id")
      .maybeSingle();

    if (advanceError) {
      throw new Error(advanceError.message);
    }

    if (updated?.id) {
      progress.phase2Advanced += 1;
    }
  }

  if (runDigest) {
    progress.digest = await publishSchoolLastMinuteDigestStories(service);
  }

  return progress;
}

async function syncLastMinuteForBookingDay(
  service: SchoolClient,
  bookingId: string,
  options: {
    requireStatus?: "confirmed" | "cancelled" | "any";
    includeDynamicSlots: boolean;
  },
): Promise<LastMinuteDaySyncProgress | { skipped: true; reason: string }> {
  const { data: booking, error } = await service
    .from("bookings")
    .select("id, status, start_at")
    .eq("id", bookingId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!booking?.id || !booking.start_at) {
    return { skipped: true, reason: "not_found" };
  }

  const status = booking.status as string;
  if (options.requireStatus === "confirmed" && status !== "confirmed") {
    return { skipped: true, reason: "not_confirmed" };
  }
  if (options.requireStatus === "cancelled" && status !== "cancelled") {
    return { skipped: true, reason: "not_cancelled" };
  }

  const dayRome = romeDayFromIso(booking.start_at as string);
  const inBand = await slotInOperationalBand(
    service,
    booking.start_at as string,
    dayRome,
  );

  if (!inBand) {
    return { skipped: true, reason: "outside_operational_band" };
  }

  return syncLastMinuteForDay(service, dayRome, {
    runDigest: true,
    cancelIfNotOperational: false,
    includeDynamicSlots: options.includeDynamicSlots,
  });
}

export async function syncLastMinuteAfterBookingConfirmed(
  service: SchoolClient,
  bookingId: string,
): Promise<LastMinuteDaySyncProgress | { skipped: true; reason: string }> {
  return syncLastMinuteForBookingDay(service, bookingId, {
    requireStatus: "confirmed",
    includeDynamicSlots: true,
  });
}

/** Dopo annullamento o liberazione slot in fascia serata: campagne + digest storie. */
export async function syncLastMinuteAfterBookingReleased(
  service: SchoolClient,
  bookingId: string,
): Promise<LastMinuteDaySyncProgress | { skipped: true; reason: string }> {
  return syncLastMinuteForBookingDay(service, bookingId, {
    requireStatus: "cancelled",
    includeDynamicSlots: true,
  });
}