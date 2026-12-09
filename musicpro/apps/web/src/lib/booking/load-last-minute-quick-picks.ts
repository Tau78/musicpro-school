import type { SupabaseClient } from "@supabase/supabase-js";

import {
  enrichAvailabilitySlots,
  getActiveCampaignsForRoomDate,
  getOperationalWeekSchedule,
  getRoomAvailability,
  isMemberPriceEligible,
  isWithinLastMinuteWindow,
  listRooms,
  todayInRome,
  type Database,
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

async function picksForRoomDate(
  client: Client,
  room: { id: string; name: string; default_duration_minutes: number },
  date: string,
  memberPriceEligible: boolean,
  now: Date,
): Promise<LastMinuteQuickPick[]> {
  const anchorDuration =
    room.default_duration_minutes > 0 ? room.default_duration_minutes : 120;

  const [availability, campaigns, operationalSchedule] = await Promise.all([
    getRoomAvailability(client, room.id, date, anchorDuration, {
      prefetchNeighbors: false,
    }),
    getActiveCampaignsForRoomDate(client, room.id, date),
    getOperationalWeekSchedule(client),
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

  return picks;
}

/** Offerte last minute prenotabili (tutte le sale attive, prossimi giorni in finestra 48h). */
export type LastMinuteQuickPicksResult = {
  offers: LastMinuteQuickPick[];
  promoPriceEligible: boolean;
};

export async function loadLastMinuteQuickPicks(
  client: Client,
  memberId: string,
  options?: { maxOffers?: number; daySpan?: number },
): Promise<LastMinuteQuickPicksResult> {
  const maxOffers = options?.maxOffers ?? 12;
  const daySpan = options?.daySpan ?? 3;

  const promoPriceEligible = await isMemberPriceEligible(client, memberId);

  const rooms = await listRooms(client);
  if (rooms.length === 0) {
    return { offers: [], promoPriceEligible };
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
          {
            id: room.id,
            name: room.name,
            default_duration_minutes: room.default_duration_minutes,
          },
          date,
          promoPriceEligible,
          now,
        ).catch(() => [] as LastMinuteQuickPick[]),
      ),
    ),
  );

  const offers = chunks
    .flat()
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .slice(0, maxOffers);

  return { offers, promoPriceEligible };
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