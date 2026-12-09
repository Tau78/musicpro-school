import {
  countPendingApprovalBookings,
  getCreditsCirculationSummary,
  getMemberCreditBalance,
  listIntentsForStaff,
  listLessonsInRange,
  listLessonsOnDate,
  listPendingCourseCloseRequests,
  listPendingCourses,
  listPendingLessonChangeRequests,
  listRooms,
  listTeacherCashAdvances,
  type Room,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";

function addDaysIso(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

export async function loadStaffDashboardHub(
  supabase: Awaited<ReturnType<typeof createClient>>,
  memberId: string,
  today: string,
  flags: {
    showBookingsCalendar: boolean;
    showStaffLessons: boolean;
    showTeacherLessons: boolean;
    loadCreditsInCirculation?: boolean;
  },
) {
  const {
    showBookingsCalendar,
    showStaffLessons,
    showTeacherLessons,
    loadCreditsInCirculation = false,
  } = flags;
  const showLessons = showStaffLessons || showTeacherLessons;

  const [
    pendingApprovalCount,
    bookingRooms,
    pendingCourses,
    changeRequests,
    cashAdvances,
    closeRequests,
    lessonIntents,
    todayLessons,
    arrearsRange,
    creditBalance,
    circulation,
  ] = await Promise.all([
    showBookingsCalendar
      ? countPendingApprovalBookings(supabase)
      : Promise.resolve(0),
    showBookingsCalendar
      ? listRooms(supabase)
      : Promise.resolve([] as Room[]),
    showStaffLessons
      ? listPendingCourses(supabase)
      : Promise.resolve([]),
    showStaffLessons
      ? listPendingLessonChangeRequests(supabase)
      : Promise.resolve([]),
    showStaffLessons
      ? listTeacherCashAdvances(supabase, { status: "pending" })
      : Promise.resolve([]),
    showStaffLessons
      ? listPendingCourseCloseRequests(supabase)
      : Promise.resolve([]),
    showStaffLessons
      ? listIntentsForStaff(supabase).catch(() => [])
      : Promise.resolve([]),
    showLessons
      ? listLessonsOnDate(supabase, today, {
          includePendingHold: true,
          ...(showStaffLessons ? {} : { teacherMemberId: memberId }),
        }).catch(() => [])
      : Promise.resolve([]),
    showStaffLessons
      ? listLessonsInRange(supabase, {
          from: addDaysIso(today, -14),
          to: addDaysIso(today, 1),
        }).catch(() => [])
      : Promise.resolve([]),
    getMemberCreditBalance(supabase, memberId).catch(() => null),
    loadCreditsInCirculation
      ? getCreditsCirculationSummary(supabase).catch(() => null)
      : Promise.resolve(null),
  ]);

  const arrearsCount = showStaffLessons
    ? arrearsRange.filter(
        (lesson) =>
          !lesson.hasAttendance &&
          !lesson.id.startsWith("hold:") &&
          lesson.courseStatus !== "in_attesa",
      ).length
    : 0;

  const lessonDeskCount =
    pendingCourses.length +
    changeRequests.length +
    cashAdvances.length +
    closeRequests.length;
  const lessonIntentCount = lessonIntents.filter(
    (intent) => intent.paymentState !== "converted",
  ).length;
  const codaCount = lessonDeskCount + lessonIntentCount;
  const lessonsAlertHref =
    lessonDeskCount > 0
      ? "/admin/lezioni/corsi#da-fare"
      : "/admin/lezioni/corsi#richieste";

  const creditsInCirculation =
    circulation == null ? null : circulation.totalAvailable;

  return {
    showBookings: showBookingsCalendar,
    showStaffLessons,
    showTeacherLessons,
    pendingApprovalCount,
    codaCount,
    lessonsAlertHref,
    arrearsCount,
    bookingRooms,
    todayLessons,
    creditAvailable: creditBalance?.available ?? 0,
    creditsInCirculation,
  };
}
