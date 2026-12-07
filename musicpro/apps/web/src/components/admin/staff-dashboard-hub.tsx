import Link from "next/link";
import type { ReactNode } from "react";

import {
  type CalendarLesson,
  getRomeMinutesFromMidnight,
  minutesToTimeLabel,
  type Room,
} from "@musicpro/database";

import { StaffQuickBookingAction } from "@/components/admin/staff-quick-booking-action";
import { TeacherAbsenceOpenButton } from "@/components/lezioni/teacher-absent-actions";
import {
  lessonCourseId,
  oggiLessonTitle,
} from "@/lib/lezioni/oggi-lesson";

export interface StaffDashboardHubProps {
  showBookings: boolean;
  showStaffLessons: boolean;
  showTeacherLessons: boolean;
  pendingApprovalCount: number;
  codaCount: number;
  /** Dove porta il numerino Lezioni: coda operativa o richieste corso. */
  lessonsAlertHref?: string;
  arrearsCount: number;
  bookingRooms?: Room[];
  todayLessons: CalendarLesson[];
  today?: string;
  actorMemberId?: string;
}

function TodoPill({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center rounded-full border border-amber-300/80 bg-amber-50/90 px-3 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100"
    >
      {label}
    </Link>
  );
}

function lessonTimeLabel(lesson: CalendarLesson): string {
  if (!lesson.startsAt) return "—";
  const start = minutesToTimeLabel(getRomeMinutesFromMidnight(lesson.startsAt));
  const end = lesson.endsAt
    ? minutesToTimeLabel(getRomeMinutesFromMidnight(lesson.endsAt))
    : null;
  return end ? `${start}–${end}` : start;
}

function CompactRow({
  href,
  title,
  meta,
}: {
  href: string;
  title: string;
  meta: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-white/60"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-neutral-900">{title}</p>
        <p className="truncate text-xs text-neutral-600">{meta}</p>
      </div>
    </Link>
  );
}

export function StaffDashboardHub({
  showBookings,
  showStaffLessons,
  showTeacherLessons,
  pendingApprovalCount,
  codaCount,
  lessonsAlertHref = "/admin/lezioni/corsi#da-fare",
  arrearsCount,
  bookingRooms = [],
  todayLessons,
  today = "",
  actorMemberId,
  embeddedCalendar = null,
}: StaffDashboardHubProps & {
  embeddedCalendar?: ReactNode;
}) {
  const lessonsTodayHref = showStaffLessons
    ? "/admin/lezioni/oggi"
    : "/lezioni/oggi";
  const courseDetailBasePath = showStaffLessons
    ? "/admin/lezioni/corsi"
    : "/lezioni/corsi";

  const moreLessons = todayLessons.slice(0, 4);

  const todoItems: { href: string; label: string }[] = [];
  if (showBookings && pendingApprovalCount > 0) {
    todoItems.push({
      href: "/admin/prove",
      label: `${pendingApprovalCount} da approvare`,
    });
  }
  if (showStaffLessons && codaCount > 0) {
    todoItems.push({
      href: lessonsAlertHref,
      label: `${codaCount} da fare`,
    });
  }
  if (showStaffLessons && arrearsCount > 0) {
    todoItems.push({
      href: "/admin/lezioni/oggi",
      label: `${arrearsCount} presenze da segnare`,
    });
  }

  return (
    <div className="space-y-4">
      {embeddedCalendar ? (
        <div className="min-w-0">
          {embeddedCalendar}
          {showBookings && today ? (
            <div className="mt-2 flex min-w-0 max-w-full justify-end">
              <StaffQuickBookingAction
                rooms={bookingRooms}
                today={today}
                variant="toolbar"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {todoItems.length > 0 || (showTeacherLessons && actorMemberId) ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {todoItems.map((item) => (
            <TodoPill key={item.href} href={item.href} label={item.label} />
          ))}
          {showTeacherLessons && actorMemberId ? (
            <TeacherAbsenceOpenButton
              actorMemberId={actorMemberId}
              isStaff={showStaffLessons}
            />
          ) : null}
        </div>
      ) : null}

      {moreLessons.length > 0 ? (
        <section className="glass-card p-3 sm:p-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Lezioni oggi
            </h2>
            <Link
              href={lessonsTodayHref}
              className="text-xs font-medium text-[var(--brand)] hover:underline"
            >
              Registro
            </Link>
          </div>
          <div className="divide-y divide-neutral-200/80">
            {moreLessons.map((lesson) => (
              <CompactRow
                key={lesson.id}
                href={`${courseDetailBasePath}/${lessonCourseId(lesson)}`}
                title={oggiLessonTitle(lesson)}
                meta={`${lessonTimeLabel(lesson)}${lesson.roomName ? ` · ${lesson.roomName}` : ""}`}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}