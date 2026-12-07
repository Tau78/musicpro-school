import type { CalendarViewParam } from "@/lib/lezioni/calendar-range";

const STORAGE_KEY = "musicpro.lessons.calendarView";

const PERSISTED_VIEWS = new Set<CalendarViewParam>(["day", "3day", "week"]);

export function readPersistedCalendarView(): CalendarViewParam | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "day" || raw === "3day" || raw === "week") return raw;
  } catch {
    /* storage bloccato */
  }
  return null;
}

export function writePersistedCalendarView(view: CalendarViewParam): void {
  if (!PERSISTED_VIEWS.has(view)) return;
  try {
    localStorage.setItem(STORAGE_KEY, view);
  } catch {
    /* storage bloccato */
  }
}