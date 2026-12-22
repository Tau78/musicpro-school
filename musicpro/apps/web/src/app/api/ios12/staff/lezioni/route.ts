import { NextResponse } from "next/server";

import {
  listLessonsInRange,
  listLessonsOnDate,
  listPendingCourses,
  listPendingLessonChangeRequests,
  todayInRome,
} from "@musicpro/database";

import { canManageMembers } from "@/lib/admin/roles";
import {
  ios12StaffError,
  isIos12StaffAuth,
  mapTodayLesson,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";
import { isLessonsModuleEnabled } from "@/lib/lessons-module";

export const dynamic = "force-dynamic";

function addDaysIso(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export async function GET(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;

  if (!isLessonsModuleEnabled() || !canManageMembers(auth.member.roles)) {
    return NextResponse.json({ enabled: false });
  }

  const today = todayInRome();

  try {
    const [todayLessons, pendingCourses, changeRequests, arrearsRange] =
      await Promise.all([
        listLessonsOnDate(auth.supabase, today, {
          includePendingHold: true,
        }).catch(() => []),
        listPendingCourses(auth.supabase),
        listPendingLessonChangeRequests(auth.supabase).catch(() => []),
        listLessonsInRange(auth.supabase, {
          from: addDaysIso(today, -14),
          to: addDaysIso(today, 1),
        }).catch(() => []),
      ]);

    const arrearsCount = arrearsRange.filter(
      (lesson) =>
        !lesson.hasAttendance &&
        !lesson.id.startsWith("hold:") &&
        lesson.courseStatus !== "in_attesa",
    ).length;

    return NextResponse.json({
      enabled: true,
      today,
      todayLessons: todayLessons
        .filter((lesson) => !lesson.id.startsWith("hold:"))
        .map(mapTodayLesson),
      pendingCourses: pendingCourses.map((course) => ({
        id: course.id,
        name: course.name,
        holdUntil: course.holdUntil,
      })),
      changeRequestsCount: changeRequests.length,
      changeRequests: changeRequests.map((row) => ({
        id: row.id,
        lessonId: row.lessonId,
        courseId: row.courseId,
        requestedStartsAt: row.requestedStartsAt,
        requestedRoomId: row.requestedRoomId,
        scope: row.scope,
        note: row.note,
      })),
      arrearsCount,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}
