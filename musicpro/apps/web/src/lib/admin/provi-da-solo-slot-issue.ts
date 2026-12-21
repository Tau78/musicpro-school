import {
  getRomeDayOfWeek,
  isSlotInProviSchedule,
  minutesToTimeLabel,
  proviDayLabel,
  romeLocalInputToUtcIso,
  type ProviScheduleEntry,
} from "@musicpro/database";

function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

export function proviDaSoloSlotIssue(
  startLocal: string,
  durationMinutes: number,
  roomName: string,
  schedule: ProviScheduleEntry[],
): string | null {
  if (!startLocal || schedule.length === 0) return null;
  try {
    const startAt = romeLocalInputToUtcIso(startLocal);
    const endAt = addMinutesIso(startAt, durationMinutes);
    if (isSlotInProviSchedule(startAt, endAt, schedule)) return null;
    const dayOfWeek = getRomeDayOfWeek(startAt);
    const windows = schedule
      .filter((entry) => entry.enabled && entry.dayOfWeek === dayOfWeek)
      .map(
        (entry) =>
          `${minutesToTimeLabel(entry.startMinute)}–${minutesToTimeLabel(entry.endMinute)}`,
      );
    const dayLabel = proviDayLabel(dayOfWeek).toLowerCase();
    if (windows.length === 0) {
      return `«Provo da solo» non è disponibile in sala ${roomName} di ${dayLabel}.`;
    }
    return `«Provo da solo» in sala ${roomName} di ${dayLabel} è consentito ${windows.join(", ")}. Questo orario è fuori fascia.`;
  } catch {
    return null;
  }
}
