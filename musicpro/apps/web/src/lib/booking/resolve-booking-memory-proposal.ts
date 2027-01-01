import type {
  BookingMemoryRoomHint,
  Room,
  TimeSlot,
} from "@musicpro/database";
import {
  addBookingCalendarDays,
  durationOptionsForRoom,
  fetchRoomAvailability,
  getRomeDayOfWeek,
  romeLocalInputToUtcIso,
  todayInRome,
} from "@musicpro/database";

import {
  parsePreferredTimeToMinutes,
  pickClosestSlot,
  slotStartMinutesOnDate,
} from "@/lib/booking/smart-slot-search";

export type BookingMemoryProposal = {
  roomId: string;
  date: string;
  durationMinutes: number;
  preferredTime: string;
  slot: TimeSlot | null;
  bandId: string | null;
  microphoneCount: number | null;
  proviDaSolo: boolean;
  slotMatched: boolean;
  slotHintMessage: string;
  durationClampedNote: string | null;
};

function romeDateWeekday(date: string): number {
  return getRomeDayOfWeek(romeLocalInputToUtcIso(`${date}T12:00`));
}

export function nextDateOnOrAfterWeekday(
  weekdayRome: number,
  minDate: string,
): string {
  let cursor = minDate;
  for (let i = 0; i < 370; i++) {
    if (romeDateWeekday(cursor) === weekdayRome) return cursor;
    cursor = addBookingCalendarDays(cursor, 1);
  }
  return minDate;
}

export function clampDurationForRoom(
  room: Room,
  minutes: number,
): { minutes: number; clamped: boolean } {
  const options = durationOptionsForRoom(room);
  if (options.length === 0) {
    return { minutes, clamped: false };
  }
  if (options.includes(minutes)) {
    return { minutes, clamped: false };
  }
  let best = options[0]!;
  let bestDelta = Math.abs(best - minutes);
  for (const option of options) {
    const delta = Math.abs(option - minutes);
    if (delta < bestDelta) {
      best = option;
      bestDelta = delta;
    }
  }
  return { minutes: best, clamped: best !== minutes };
}

function bookableSlots(slots: TimeSlot[]): TimeSlot[] {
  return slots.filter(
    (slot) => slot.available && slot.leadTimeCategory !== "too_late",
  );
}

function findSlotAtMinutes(
  slots: TimeSlot[],
  date: string,
  targetMinutes: number,
): TimeSlot | null {
  for (const slot of bookableSlots(slots)) {
    const start = slotStartMinutesOnDate(slot.startAt, date);
    if (start === targetMinutes) return slot;
  }
  return null;
}

async function matchOnRoom(
  room: Room,
  date: string,
  durationMinutes: number,
  preferredTime: string,
): Promise<TimeSlot | null> {
  const availability = await fetchRoomAvailability(
    room.id,
    date,
    durationMinutes,
  );
  const slots = availability.slots;
  const preferred = parsePreferredTimeToMinutes(preferredTime);
  if (preferred == null) return null;

  const exact = findSlotAtMinutes(slots, date, preferred);
  if (exact) return exact;

  const plusHour = findSlotAtMinutes(slots, date, preferred + 60);
  if (plusHour) return plusHour;

  const closest = pickClosestSlot(bookableSlots(slots), date, preferredTime);
  if (!closest) return null;

  const start = slotStartMinutesOnDate(closest.startAt, date);
  if (start == null) return null;
  if (Math.abs(start - preferred) > 120) return null;
  return closest;
}

function uniqueRoomIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export async function resolveBookingMemoryProposal(
  hint: BookingMemoryRoomHint,
  rooms: Room[],
  allHints: BookingMemoryRoomHint[],
  today: string = todayInRome(),
): Promise<BookingMemoryProposal> {
  const preferredTime = hint.lastBooking.preferredTimeRome;
  const date = nextDateOnOrAfterWeekday(hint.lastBooking.weekdayRome, today);
  const primaryRoom = rooms.find((room) => room.id === hint.roomId);
  const durationBase = hint.lastBooking.durationMinutes;

  let durationMinutes = durationBase;
  let durationClampedNote: string | null = null;
  if (primaryRoom) {
    const clamped = clampDurationForRoom(primaryRoom, durationBase);
    durationMinutes = clamped.minutes;
    if (clamped.clamped) {
      durationClampedNote = `Durata adeguata alle regole della sala (${durationMinutes} min).`;
    }
  }

  const otherHintIds = allHints
    .filter((row) => row.roomId !== hint.roomId)
    .sort((a, b) => b.bookingCount - a.bookingCount)
    .map((row) => row.roomId);

  const tryOrder = uniqueRoomIds([
    hint.roomId,
    ...otherHintIds,
    ...rooms.map((room) => room.id),
  ]);

  for (const roomId of tryOrder) {
    const room = rooms.find((row) => row.id === roomId);
    if (!room) continue;
    const durationForRoom =
      roomId === hint.roomId
        ? durationMinutes
        : clampDurationForRoom(room, durationBase).minutes;
    const slot = await matchOnRoom(
      room,
      date,
      durationForRoom,
      preferredTime,
    );
    if (slot) {
      return {
        roomId: room.id,
        date,
        durationMinutes: durationForRoom,
        preferredTime,
        slot,
        bandId: hint.lastBooking.bandId,
        microphoneCount: hint.lastBooking.microphoneCount,
        proviDaSolo: hint.lastBooking.proviDaSolo,
        slotMatched: true,
        slotHintMessage: `Orario simile all'abitudine (~${preferredTime})`,
        durationClampedNote:
          roomId === hint.roomId ? durationClampedNote : null,
      };
    }
  }

  return {
    roomId: hint.roomId,
    date,
    durationMinutes,
    preferredTime,
    slot: null,
    bandId: hint.lastBooking.bandId,
    microphoneCount: hint.lastBooking.microphoneCount,
    proviDaSolo: hint.lastBooking.proviDaSolo,
    slotMatched: false,
    slotHintMessage:
      "Nessun orario simile libero in questa data. Scegli sala, giorno e orario.",
    durationClampedNote,
  };
}