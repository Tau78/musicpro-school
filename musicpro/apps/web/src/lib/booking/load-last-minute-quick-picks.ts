import type { SupabaseClient } from "@supabase/supabase-js";

import {
  BOOKING_TIMEZONE,
  calculateBookingPrice,
  computeLastMinuteTotalPriceEurWithPercent,
  enrichAvailabilitySlots,
  getActiveCampaignsForRoomDate,
  getLastMinuteProductSettings,
  getOperationalWeekSchedule,
  getRoomAvailability,
  isMemberPriceEligible,
  isWithinLastMinuteWindow,
  lastMinuteCampaignEndAt,
  lastMinuteDiscountPercentForSlotStart,
  listRooms,
  sameInstant,
  todayInRome,
  type Database,
  type LastMinuteProductSettings,
  type Room,
  type TimeSlot,
} from "@musicpro/database";

export type LastMinuteQuickPick = {
  roomId: string;
  roomName: string;
  date: string;
  startAt: string;
  endAt: string;
  label: string;
  durationMinutes: number;
  phase: 1 | 2;
  finalPriceEur?: number;
  basePriceEur?: number;
  campaignId: string;
  discountPercent?: number;
};

type Client = SupabaseClient<Database>;

function addDaysRome(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function slotDurationMinutes(slot: TimeSlot): number {
  const ms = Date.parse(slot.endAt) - Date.parse(slot.startAt);
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.round(ms / 60_000);
}

function formatTimeRangeLabel(startAt: string, endAt: string): string {
  const timeFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${timeFmt.format(new Date(startAt))} – ${timeFmt.format(new Date(endAt))}`;
}

async function picksForRoomDate(
  client: Client,
  room: Room,
  date: string,
  memberPriceEligible: boolean,
  now: Date,
  productSettings: LastMinuteProductSettings,
  operationalSchedule: Awaited<ReturnType<typeof getOperationalWeekSchedule>>,
): Promise<LastMinuteQuickPick[]> {
  const anchorDuration =
    room.default_duration_minutes > 0 ? room.default_duration_minutes : 120;

  const [availability, campaigns] = await Promise.all([
    getRoomAvailability(client, room.id, date, anchorDuration, {
      prefetchNeighbors: false,
    }),
    getActiveCampaignsForRoomDate(client, room.id, date),
  ]);

  if (!campaigns.length) return [];

  const slots = enrichAvailabilitySlots(
    availability.slots,
    campaigns,
    memberPriceEligible,
    now,
    {
      operationalSchedule,
      anchorDurationMinutes: anchorDuration,
      showLastMinuteWithoutPromo: true,
      productSettings,
    },
  );

  const picks: LastMinuteQuickPick[] = [];

  for (const slot of slots) {
    if (!slot.available || !slot.lastMinute?.campaignId) continue;
    if (!isWithinLastMinuteWindow(slot.startAt, now)) continue;

    const durationMinutes = slotDurationMinutes(slot);
    if (durationMinutes <= 0) continue;

    picks.push({
      roomId: room.id,
      roomName: room.name,
      date,
      startAt: slot.startAt,
      endAt: slot.endAt,
      label: slot.label,
      durationMinutes,
      phase: slot.lastMinute.phase,
      finalPriceEur: slot.lastMinute.finalPriceEur,
      basePriceEur: slot.priceEur ?? undefined,
      discountPercent: slot.lastMinute.discountPercent,
      campaignId: slot.lastMinute.campaignId!,
    });
  }

  const coveredCampaignIds = new Set(picks.map((p) => p.campaignId));

  for (const campaign of campaigns) {
    if (campaign.phase !== "phase1" && campaign.phase !== "phase2") continue;
    if (coveredCampaignIds.has(campaign.id)) continue;

    const startAt = campaign.start_at;
    const endAt = campaign.end_at;
    const durationMinutes = Math.round(
      (Date.parse(endAt) - Date.parse(startAt)) / 60_000,
    );
    if (durationMinutes <= 0) continue;
    if (!isWithinLastMinuteWindow(startAt, now)) continue;

    const anchorEnd = lastMinuteCampaignEndAt(startAt, anchorDuration);
    if (sameInstant(endAt, anchorEnd)) continue;

    const basePriceEur = calculateBookingPrice(room, durationMinutes);
    const phase: 1 | 2 = campaign.phase === "phase2" ? 2 : 1;
    const discountPercent = memberPriceEligible
      ? lastMinuteDiscountPercentForSlotStart(
          startAt,
          now,
          productSettings,
        )
      : undefined;
    const finalPriceEur =
      memberPriceEligible && discountPercent != null
        ? computeLastMinuteTotalPriceEurWithPercent(
            basePriceEur,
            durationMinutes,
            anchorDuration,
            discountPercent,
          )
        : undefined;

    picks.push({
      roomId: room.id,
      roomName: room.name,
      date,
      startAt,
      endAt,
      label: formatTimeRangeLabel(startAt, endAt),
      durationMinutes,
      phase,
      finalPriceEur,
      basePriceEur,
      discountPercent,
      campaignId: campaign.id,
    });
  }

  return picks;
}

/** Offerte last minute prenotabili (tutte le sale attive, prossimi giorni in finestra 48h). */
export type LastMinuteQuickPicksResult = {
  offers: LastMinuteQuickPick[];
  promoPriceEligible: boolean;
  overflowTonight: number;
  overflowUpcoming: number;
};

export async function loadLastMinuteQuickPicks(
  client: Client,
  memberId: string,
  options?: { daySpan?: number },
): Promise<LastMinuteQuickPicksResult> {
  const daySpan = options?.daySpan ?? 3;

  const [promoPriceEligible, productSettings, operationalSchedule] =
    await Promise.all([
      isMemberPriceEligible(client, memberId),
      getLastMinuteProductSettings(client),
      getOperationalWeekSchedule(client),
    ]);

  const rooms = await listRooms(client);
  if (rooms.length === 0) {
    return {
      offers: [],
      promoPriceEligible,
      overflowTonight: 0,
      overflowUpcoming: 0,
    };
  }

  const startDay = todayInRome();
  const dates: string[] = [];
  for (let i = 0; i < daySpan; i += 1) {
    dates.push(addDaysRome(startDay, i));
  }

  const now = new Date();
  const chunks = await Promise.all(
    rooms.flatMap((room) =>
      dates.map((date) =>
        picksForRoomDate(
          client,
          room,
          date,
          promoPriceEligible,
          now,
          productSettings,
          operationalSchedule,
        ).catch(() => [] as LastMinuteQuickPick[]),
      ),
    ),
  );

  const all = chunks.flat().sort((a, b) => a.startAt.localeCompare(b.startAt));
  const tonight = all.filter((o) => o.date === startDay);
  const upcoming = all.filter((o) => o.date !== startDay);

  const overflowTonight = Math.max(
    0,
    tonight.length - productSettings.chipMaxTonight,
  );
  const overflowUpcoming = Math.max(
    0,
    upcoming.length - productSettings.chipMaxUpcoming,
  );

  const offers = [
    ...tonight.slice(0, productSettings.chipMaxTonight),
    ...upcoming.slice(0, productSettings.chipMaxUpcoming),
  ];

  return {
    offers,
    promoPriceEligible,
    overflowTonight,
    overflowUpcoming,
  };
}

export function lastMinuteQuickPickKey(pick: LastMinuteQuickPick): string {
  return `${pick.campaignId}|${pick.startAt}`;
}

export function lastMinuteSlotPickKey(
  slot: Pick<TimeSlot, "startAt" | "lastMinute">,
): string | null {
  const campaignId = slot.lastMinute?.campaignId;
  if (!campaignId) return null;
  return `${campaignId}|${slot.startAt}`;
}

export function quickPickToTimeSlot(pick: LastMinuteQuickPick): TimeSlot {
  return {
    startAt: pick.startAt,
    endAt: pick.endAt,
    label: pick.label,
    available: true,
    priceEur: pick.basePriceEur,
    lastMinute: {
      phase: pick.phase,
      campaignId: pick.campaignId,
      finalPriceEur: pick.finalPriceEur,
    },
  };
}