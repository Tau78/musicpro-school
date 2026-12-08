import type { CourseDetail, Lesson } from "@musicpro/database";

import type { CalendarLesson } from "@/components/lezioni/lessons-calendar";
import type { CourseLessonProgrammingHint } from "@/components/lezioni/load-course-page-data";

export function buildCalendarLessonFromCourse(
  lesson: Lesson,
  course: CourseDetail,
  roomsById: Record<string, string>,
  hint?: CourseLessonProgrammingHint,
): CalendarLesson {
  const studentNames = course.enrollments
    .filter((row) => !row.leftAt)
    .map((row) => `${row.lastName} ${row.firstName}`.trim())
    .filter(Boolean);

  return {
    id: lesson.id,
    courseId: lesson.courseId,
    sequenceNumber: lesson.sequenceNumber,
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
    roomId: lesson.roomId,
    courseName: course.name,
    courseKind: course.courseKind,
    courseStatus: course.status,
    isTrial: course.isTrial,
    studentNames,
    titularMemberId: course.titular?.memberId,
    titularFirstName: course.titular?.firstName ?? null,
    titularLastName: course.titular?.lastName ?? null,
    roomName: lesson.roomId ? (roomsById[lesson.roomId] ?? null) : null,
    hasAttendance: hint?.hasAttendance ?? false,
    placement: lesson.placement,
  };
}