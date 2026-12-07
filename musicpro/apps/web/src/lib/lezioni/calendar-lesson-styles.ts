import { googleEventColorStyle } from "@musicpro/database";

import type { CalendarLesson } from "@/components/lezioni/lessons-calendar";

export type CalendarColorContext = {
  colorByRoom: boolean;
  roomColorById: Map<string, string | null>;
};

export function buildCalendarColorContext(
  colorByRoom: boolean,
  rooms: { id: string; googleCalendarColorId?: string | null }[],
): CalendarColorContext {
  return {
    colorByRoom,
    roomColorById: new Map(
      rooms.map((room) => [
        room.id,
        room.googleCalendarColorId?.trim() || null,
      ]),
    ),
  };
}

export function isCalendarBooking(lesson: CalendarLesson): boolean {
  return lesson.source === "booking" || lesson.id.startsWith("booking:");
}

export function isCalendarExternal(lesson: CalendarLesson): boolean {
  return lesson.source === "external" || lesson.id.startsWith("external:");
}

function isNativeLesson(lesson: CalendarLesson): boolean {
  return !isCalendarBooking(lesson) && !isCalendarExternal(lesson);
}

export function resolveCalendarColorId(
  lesson: CalendarLesson,
  ctx: CalendarColorContext,
): string | null {
  if (isCalendarBooking(lesson) || isCalendarExternal(lesson)) {
    return lesson.calendarColorId?.trim() || null;
  }
  if (ctx.colorByRoom && lesson.roomId) {
    const roomColor = ctx.roomColorById.get(lesson.roomId);
    if (roomColor) return roomColor;
  }
  return lesson.calendarColorId?.trim() || null;
}

export function calendarColorCss(
  lesson: CalendarLesson,
  ctx: CalendarColorContext,
): { backgroundColor: string; borderColor: string } | undefined {
  const colors = googleEventColorStyle(resolveCalendarColorId(lesson, ctx));
  if (!colors) return undefined;
  return { backgroundColor: colors.bg, borderColor: colors.border };
}

export function lessonCardClass(
  lesson: CalendarLesson,
  ctx: CalendarColorContext,
): string {
  const colorId = resolveCalendarColorId(lesson, ctx);
  const hasRoomPalette = Boolean(colorId);

  if (isCalendarExternal(lesson)) {
    return hasRoomPalette
      ? "border"
      : "bg-neutral-100 border-neutral-400";
  }
  if (isCalendarBooking(lesson)) {
    const proveAccent =
      "border-2 border-solid shadow-[inset_3px_0_0_0_var(--brand)]";
    if (lesson.bookingStatus === "pending_approval") {
      return hasRoomPalette
        ? `${proveAccent} border-dashed border-[var(--brand)]/70`
        : "bg-emerald-50 border-2 border-dashed border-emerald-500";
    }
    return hasRoomPalette
      ? `${proveAccent} border-[var(--brand)]/45`
      : "bg-emerald-100 border-2 border-solid border-emerald-500 shadow-[inset_3px_0_0_0_var(--brand)]";
  }

  if (ctx.colorByRoom && lesson.roomId && hasRoomPalette) {
    const pending =
      lesson.courseStatus === "in_attesa" || lesson.placement === "da_piazzare";
    const lessonDash = "border-2 border-dashed";
    if (lesson.isTrial) {
      return pending
        ? `${lessonDash} border-rose-400 border-amber-500`
        : `${lessonDash} border-rose-400`;
    }
    return pending
      ? `${lessonDash} border-amber-500`
      : `${lessonDash} border-neutral-500/70`;
  }

  const dashed =
    lesson.courseStatus === "in_attesa" || lesson.placement === "da_piazzare"
      ? "border-dashed border-amber-400"
      : "";
  if (lesson.isTrial) {
    return `bg-rose-100 ${dashed || "border-rose-300"}`;
  }
  switch (lesson.courseKind) {
    case "gruppo":
      return `bg-sky-100 ${dashed || "border-sky-300"}`;
    case "online":
      return `bg-violet-100 ${dashed || "border-violet-300"}`;
    case "individuale":
    default:
      return `bg-amber-100 ${dashed || "border-amber-300"}`;
  }
}

export function showLessonKindChip(
  lesson: CalendarLesson,
  ctx: CalendarColorContext,
): boolean {
  return (
    ctx.colorByRoom &&
    isNativeLesson(lesson) &&
    Boolean(lesson.roomId && resolveCalendarColorId(lesson, ctx))
  );
}