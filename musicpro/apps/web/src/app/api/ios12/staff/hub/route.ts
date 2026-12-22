import { NextResponse } from "next/server";

import { todayInRome } from "@musicpro/database";

import { canManageBookings, canManageMembers } from "@/lib/admin/roles";
import { loadStaffDashboardHub } from "@/lib/dashboard/load-staff-hub";
import {
  ios12StaffError,
  isIos12StaffAuth,
  listStaffDayBookings,
  mapStaffBooking,
  mapTodayLesson,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";
import { isLessonsModuleEnabled } from "@/lib/lessons-module";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;

  const { supabase, member } = auth;
  const today = todayInRome();
  const showBookingsCalendar = canManageBookings(member.roles);
  const showStaffLessons =
    canManageMembers(member.roles) && isLessonsModuleEnabled();

  try {
    const hub = await loadStaffDashboardHub(supabase, member.id, today, {
      showBookingsCalendar,
      showStaffLessons,
      showTeacherLessons: false,
    });

    const todayBookings = showBookingsCalendar
      ? (await listStaffDayBookings(supabase, today)).map(mapStaffBooking)
      : [];

    return NextResponse.json({
      today,
      pendingApprovalCount: hub.pendingApprovalCount,
      codaCount: hub.codaCount,
      arrearsCount: hub.arrearsCount,
      todayLessons: hub.todayLessons
        .filter((lesson) => !lesson.id.startsWith("hold:"))
        .map(mapTodayLesson),
      todayBookings,
      rooms: hub.bookingRooms.map((room) => ({
        id: room.id,
        name: room.name,
        defaultDurationMinutes: room.default_duration_minutes,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}
