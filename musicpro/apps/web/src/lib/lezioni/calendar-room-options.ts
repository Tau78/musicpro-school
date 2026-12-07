import type { Room } from "@musicpro/database";

export type CalendarRoomOption = {
  id: string;
  name: string;
  googleCalendarColorId: string | null;
};

export function calendarRoomOptionsFromRooms(
  rooms: Pick<Room, "id" | "name" | "google_calendar_color_id">[],
): CalendarRoomOption[] {
  return rooms.map((room) => ({
    id: room.id,
    name: room.name,
    googleCalendarColorId: room.google_calendar_color_id ?? null,
  }));
}