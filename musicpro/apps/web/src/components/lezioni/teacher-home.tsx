import Link from "next/link";
import { Children, type ReactNode } from "react";

import {
  getTeacherProfile,
  listCoordinatedCourses,
  listCourses,
  listIntentsForTeacher,
  listLessonsInRange,
  listRoomsForLessons,
  listUnplacedLessons,
  todayInRome,
  type CalendarLesson,
  type Course,
  type Lesson,
} from "@musicpro/database";

import {
  AttendanceToastStack,
  type AttendanceToastLesson,
} from "@/components/lezioni/attendance-toast-stack";
import { TeacherAbsenceOpenButton } from "@/components/lezioni/teacher-absent-actions";
import { TeacherExtraLessonOpenButton } from "@/components/lezioni/teacher-extra-lesson-dialog";
import {
  CollapsibleHomeSection,
  UpcomingLessonsSection,
} from "@/components/lezioni/teacher-home-blocks";
import { courseSlotLabel } from "@/components/lezioni/course-labels";
import { createClient } from "@/lib/supabase/server";

const PREVIEW = 4;

export type TeacherHomeData = {
  attendance: CalendarLesson[];
  upcoming: CalendarLesson[];
  unplaced: Lesson[];
  courses: Course[];
  coordinatedCount: number;
  enrollmentIntentCount: number;
  canReschedule: boolean;
  rooms: { id: string; name: string }[];
};

export async function loadTeacherHomeData(
  memberId: string,
): Promise<TeacherHomeData> {
  const supabase = await createClient();
  const today = todayInRome();
  const [past, upcoming, unplaced, courses, coordinated, enrollmentIntents, rooms, profile] =
    await Promise.all([
    listLessonsInRange(supabase, {
      from: addRomeDays(today, -14),
      to: today,
      titularMemberId: memberId,
    }),
    listLessonsInRange(supabase, {
      from: today,
      to: addRomeDays(today, 14),
      titularMemberId: memberId,
    }),
    listUnplacedLessons(supabase, { titularMemberId: memberId }),
    listCourses(supabase, { titularMemberId: memberId, status: "attivo" }),
    listCoordinatedCourses(supabase, memberId),
    listIntentsForTeacher(supabase).catch(() => []),
    listRoomsForLessons(supabase),
    getTeacherProfile(supabase, memberId),
  ]);

  return {
    attendance: past.filter(
      (lesson) =>
        lesson.startsAt &&
        !lesson.hasAttendance &&
        !lesson.id.startsWith("hold:") &&
        lesson.courseStatus !== "in_attesa",
    ),
    upcoming: upcoming.filter(
      (lesson) => lesson.startsAt && !lesson.id.startsWith("hold:"),
    ),
    unplaced,
    courses,
    coordinatedCount: coordinated.length,
    enrollmentIntentCount: enrollmentIntents.filter(
      (row) => row.paymentState !== "converted",
    ).length,
    canReschedule: profile?.canReschedule ?? false,
    rooms: rooms.map((room) => ({ id: room.id, name: room.name })),
  };
}

export function TeacherHome({
  firstName,
  actorMemberId,
  data,
}: {
  firstName: string;
  actorMemberId: string;
  data: TeacherHomeData;
}) {
  const showAttendanceToasts =
    data.courses.length > 0 && data.attendance.length > 0;
  const attendanceToasts: AttendanceToastLesson[] = data.attendance.map(
    (lesson) => ({
      id: lesson.id,
      studentLabel: studentLabel(lesson),
      whenLabel: attendanceWhenLabel(lesson),
    }),
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--brand)] sm:text-4xl">
          Ciao, {firstName}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">La tua giornata in scuola</p>
        <div className="mt-3 flex min-w-0 max-w-full flex-wrap gap-2">
          <TeacherAbsenceOpenButton
            actorMemberId={actorMemberId}
            isStaff={false}
          />
          {data.courses.length > 0 ? (
            <TeacherExtraLessonOpenButton
              actorMemberId={actorMemberId}
              rooms={data.rooms}
            />
          ) : null}
        </div>
      </div>

      {showAttendanceToasts ? (
        <AttendanceToastStack
          lessons={attendanceToasts}
          actorMemberId={actorMemberId}
        />
      ) : (
        <HomeSection
          title="Presenze da inserire"
          href="/lezioni/oggi"
          count={data.attendance.length}
          empty="Nessuna presenza in ritardo."
        >
          {data.attendance.slice(0, PREVIEW).map((lesson) => (
            <HomeRow
              key={lesson.id}
              href="/lezioni/oggi"
              title={lessonLabel(lesson)}
              meta={lessonMeta(lesson)}
            />
          ))}
        </HomeSection>
      )}

      <UpcomingLessonsSection
        actorMemberId={actorMemberId}
        canReschedule={data.canReschedule}
        rooms={data.rooms}
        lessons={data.upcoming.slice(0, PREVIEW).map((lesson) => ({
          id: lesson.id,
          title: lessonLabel(lesson),
          meta: lessonMeta(lesson),
          href: `/lezioni/corsi/${lesson.courseId}`,
          canCancel: !lesson.hasAttendance && !lesson.id.startsWith("hold:"),
          lesson,
        }))}
      />

      <HomeSection
        title="Da piazzare"
        href="/lezioni/calendario"
        count={data.unplaced.length}
        empty="Nessuna lezione da mettere in calendario."
      >
        {data.unplaced.slice(0, PREVIEW).map((lesson) => {
          const courseName =
            data.courses.find((course) => course.id === lesson.courseId)?.name ??
            "Corso";
          return (
            <HomeRow
              key={lesson.id}
              href={`/lezioni/corsi/${lesson.courseId}`}
              title={`${courseName} · #${lesson.sequenceNumber}`}
              meta={
                lesson.placement === "da_recuperare"
                  ? "Da recuperare — scegli data/ora dal calendario"
                  : "Da piazzare — scegli data/ora dal calendario"
              }
            />
          );
        })}
      </HomeSection>

      <CollapsibleHomeSection
        title="Corsi attivi"
        href="/lezioni/corsi"
        count={data.courses.length}
        empty="Nessun corso attivo."
      >
        {data.courses.slice(0, PREVIEW).map((course) => (
          <HomeRow
            key={course.id}
            href={`/lezioni/corsi/${course.id}`}
            title={course.name}
            meta={courseSlotLabel(course)}
          />
        ))}
        {data.coordinatedCount > 0 ? (
          <HomeRow
            href="/lezioni/corsi"
            title="Che coordino"
            meta={
              data.coordinatedCount === 1
                ? "1 corso"
                : `${data.coordinatedCount} corsi`
            }
          />
        ) : null}
      </CollapsibleHomeSection>

      {data.enrollmentIntentCount > 0 ? (
        <HomeSection
          title="Richieste iscrizione"
          href="/lezioni/richieste"
          count={data.enrollmentIntentCount}
          empty=""
        >
          <HomeRow
            href="/lezioni/richieste"
            title="Allievi in attesa di corso"
            meta="Solo consultazione — pagamenti in segreteria"
          />
        </HomeSection>
      ) : null}

      <CollapsibleHomeSection
        title="Fatture e rimborsi"
        href="/lezioni/fatture"
        empty="Apri per notule e note spese."
      >
        <HomeRow
          href="/lezioni/notule"
          title="Notule didattiche"
          meta="Ore, compenso e firma"
        />
        <HomeRow
          href="/admin/rimborsi"
          title="Note spese"
          meta="Rimborsi già presenti in scheda"
        />
      </CollapsibleHomeSection>
    </div>
  );
}

function HomeSection({
  title,
  href,
  count,
  empty,
  children,
}: {
  title: string;
  href: string;
  count?: number;
  empty: string;
  children: ReactNode;
}) {
  const items = Children.toArray(children);
  const hasRows = items.length > 0;
  return (
    <section className="glass-card overflow-hidden p-0">
      <div className="flex items-center justify-between gap-3 border-b border-white/60 px-4 py-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-accent)]">
          {title}
          {count != null && count > 0 ? (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-950">
              {count}
            </span>
          ) : null}
        </h2>
        <Link href={href} className="text-sm font-medium text-[var(--brand)] hover:underline">
          Apri
        </Link>
      </div>
      {hasRows ? (
        <ul className="divide-y divide-neutral-100">{items}</ul>
      ) : (
        <p className="px-4 py-3 text-sm text-neutral-600">{empty}</p>
      )}
    </section>
  );
}

function HomeRow({
  href,
  title,
  meta,
}: {
  href: string;
  title: string;
  meta: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-white/60"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-neutral-900">
            {title}
          </span>
          <span className="block truncate text-xs text-neutral-600">{meta}</span>
        </span>
      </Link>
    </li>
  );
}

function lessonLabel(lesson: CalendarLesson): string {
  return lesson.courseName.trim() || lesson.studentNames[0] || "Lezione";
}

function studentLabel(lesson: CalendarLesson): string {
  const names = lesson.studentNames.map((name) => name.trim()).filter(Boolean);
  if (names.length === 0) {
    return lesson.courseName.trim() || "Allievo";
  }
  if (names.length === 1) return names[0];
  if (names.length === 2) return names.join(", ");
  return `${names[0]} +${names.length - 1}`;
}

function attendanceWhenLabel(lesson: CalendarLesson): string {
  if (!lesson.startsAt) return "—";
  const date = new Date(lesson.startsAt);
  const day = new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Rome",
  }).format(date);
  const time = new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(date);
  return `${day} · ${time}`;
}

function lessonMeta(lesson: CalendarLesson): string {
  const when = lesson.startsAt ? lessonWhenWithDate(lesson.startsAt) : "—";
  const who = lesson.studentNames.slice(0, 2).join(", ");
  const room = lesson.roomName?.trim();
  return [when, who, room].filter(Boolean).join(" · ");
}

function lessonWhenWithDate(startsAt: string): string {
  const date = new Date(startsAt);
  const day = new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Rome",
  }).format(date);
  const time = new Intl.DateTimeFormat("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(date);
  return `${day} · ${time}`;
}

function addRomeDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
