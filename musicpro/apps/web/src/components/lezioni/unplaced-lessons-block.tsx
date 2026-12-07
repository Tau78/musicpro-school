import Link from "next/link";

import {
  getCourse,
  getLessonSchoolSettings,
  listUnplacedLessons,
  todayInRome,
  type CourseDetail,
  type Lesson,
  type LessonScheduleActor,
} from "@musicpro/database";

import { CollapsibleSection } from "@/components/admin/collapsible-section";
import { UnplacedLessonActions } from "@/components/lezioni/unplaced-lesson-actions";
import { createClient } from "@/lib/supabase/server";

function formatDateTimeIt(iso: string): string {
  return new Date(iso).toLocaleString("it-IT", {
    timeZone: "Europe/Rome",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function UnplacedLessonsBlock({
  actor,
  rooms,
  courseDetailBaseHref,
  lessons: lessonsProp,
  courseId,
  titularMemberId,
  defaultOpen,
}: {
  actor: LessonScheduleActor;
  rooms: { id: string; name: string }[];
  courseDetailBaseHref: string;
  lessons?: Lesson[];
  courseId?: string;
  /** Se omesso, elenco scuola (area admin). */
  titularMemberId?: string;
  /** Default: aperta se c’è almeno una lezione. */
  defaultOpen?: boolean;
}) {
  const supabase = await createClient();
  const today = todayInRome();

  let lessons: Lesson[];
  try {
    lessons =
      lessonsProp ??
      (await listUnplacedLessons(supabase, { courseId, titularMemberId }));
  } catch (error) {
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error instanceof Error
          ? error.message
          : "Impossibile caricare le lezioni da piazzare."}
      </p>
    );
  }

  if (lessons.length === 0) return null;

  const sectionOpen = defaultOpen ?? true;
  const showTitular = actor.isStaff && !titularMemberId;

  const courseIds = [...new Set(lessons.map((lesson) => lesson.courseId))];
  const [courseRows, settings] = await Promise.all([
    Promise.all(courseIds.map((id) => getCourse(supabase, id))),
    getLessonSchoolSettings(supabase),
  ]);

  const detailsById = new Map<string, CourseDetail>();
  for (const detail of courseRows) {
    if (detail) detailsById.set(detail.id, detail);
  }

  const slotStepMinutes = settings?.slotGranularityMinutes ?? 15;

  const title =
    lessons.length === 1
      ? "Lezioni da piazzare (1)"
      : `Lezioni da piazzare (${lessons.length})`;

  return (
    <CollapsibleSection
      title={title}
      description={
        actor.isStaff && !titularMemberId
          ? "Da gestire dal docente titolare; apri il corso o passa alla vista Docente per piazzare le tue."
          : "Tocca la chip per scegliere data e ora, oppure usa RITENTA sullo slot pianificato."
      }
      defaultOpen={sectionOpen}
    >
      <ul className="space-y-2">
        {lessons.map((lesson) => {
          const detail = detailsById.get(lesson.courseId);
          const online = detail?.courseKind === "online";
          const isRecovery = lesson.placement === "da_recuperare";
          const courseName = detail?.name ?? "Corso";
          const titularName = detail?.titular
            ? `${detail.titular.lastName} ${detail.titular.firstName}`.trim()
            : null;
          return (
            <li
              key={lesson.id}
              className="space-y-1.5 rounded-lg border border-neutral-100 p-2 sm:space-y-2 sm:p-3"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                <Link
                  href={`${courseDetailBaseHref}/${lesson.courseId}`}
                  className="font-medium text-[var(--brand)] hover:underline"
                >
                  {courseName}
                </Link>
                <span className="text-neutral-500">#{lesson.sequenceNumber}</span>
                {showTitular && titularName ? (
                  <span className="text-neutral-500">· {titularName}</span>
                ) : null}
                {lesson.startsAt ? (
                  <span className="w-full text-[11px] text-neutral-600 sm:w-auto sm:text-xs">
                    Slot: {formatDateTimeIt(lesson.startsAt)}
                  </span>
                ) : null}
                {lesson.originalStartsAt ? (
                  <span className="w-full text-[11px] text-neutral-500 sm:w-auto sm:text-xs">
                    Originale: {formatDateTimeIt(lesson.originalStartsAt)}
                  </span>
                ) : null}
              </div>
              <UnplacedLessonActions
                lessonId={lesson.id}
                placement={lesson.placement}
                startsAt={lesson.startsAt}
                rooms={rooms}
                requiresRoom={!online}
                defaultRoomId={lesson.roomId ?? detail?.roomId ?? null}
                actor={actor}
                slotStepMinutes={slotStepMinutes}
                minDate={isRecovery ? today : undefined}
                placeLabel={isRecovery ? "Nuova data e ora" : undefined}
                canPlace={
                  actor.canReschedule &&
                  actor.memberId === detail?.titularMemberId &&
                  detail?.status === "attivo"
                }
                inline={false}
              />
            </li>
          );
        })}
      </ul>
    </CollapsibleSection>
  );
}
