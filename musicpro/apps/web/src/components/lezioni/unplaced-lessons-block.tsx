import Link from "next/link";

import {
  getCourse,
  listUnplacedLessons,
  todayInRome,
  type CourseDetail,
  type Lesson,
  type LessonScheduleActor,
} from "@musicpro/database";

import { CollapsibleSection } from "@/components/admin/collapsible-section";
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
  placeLessonHrefBase,
  layout = "collapsible",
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
  /** Es. `/admin/lezioni/piazza` o `/lezioni/piazza` */
  placeLessonHrefBase?: string;
  /** `embedded`: lista senza sezione collassabile (es. hub Corsi). */
  layout?: "collapsible" | "embedded";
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
  const courseRows = await Promise.all(
    courseIds.map((id) => getCourse(supabase, id)),
  );

  const detailsById = new Map<string, CourseDetail>();
  for (const detail of courseRows) {
    if (detail) detailsById.set(detail.id, detail);
  }

  const list = (
      <ul className="space-y-2">
        {lessons.map((lesson) => {
          const detail = detailsById.get(lesson.courseId);
          const isRecovery = lesson.placement === "da_recuperare";
          const courseName = detail?.name ?? "Corso";
          const titularName = detail?.titular
            ? `${detail.titular.lastName} ${detail.titular.firstName}`.trim()
            : null;
          const canPlaceLesson =
            detail?.status === "attivo" &&
            (actor.isStaff ||
              (actor.canReschedule &&
                actor.memberId === detail?.titularMemberId));
          const placeHref =
            placeLessonHrefBase && canPlaceLesson
              ? `${placeLessonHrefBase.replace(/\/$/, "")}/${lesson.id}`
              : null;
          const rowInner = (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                <span className="font-medium text-neutral-900">{courseName}</span>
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
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  {isRecovery ? "Da recuperare" : "Da piazzare"}
                </span>
                {placeHref ? (
                  <span className="text-[11px] font-semibold text-[var(--brand)]">
                    Piazza →
                  </span>
                ) : (
                  <Link
                    href={`${courseDetailBaseHref}/${lesson.courseId}`}
                    className="text-[11px] font-medium text-[var(--brand)] hover:underline"
                  >
                    Apri corso
                  </Link>
                )}
              </div>
            </>
          );
          return (
            <li key={lesson.id}>
              {placeHref ? (
                <Link
                  href={placeHref}
                  className="block space-y-1 rounded-lg border border-neutral-100 p-2 transition-colors hover:border-[var(--brand)]/30 hover:bg-[var(--brand)]/5 sm:space-y-2 sm:p-3"
                >
                  {rowInner}
                </Link>
              ) : (
                <div className="space-y-1.5 rounded-lg border border-neutral-100 p-2 sm:space-y-2 sm:p-3">
                  {rowInner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
  );

  if (layout === "embedded") {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
          Lezioni da piazzare ({lessons.length})
        </p>
        {list}
      </div>
    );
  }

  const title =
    lessons.length === 1
      ? "Lezioni da piazzare (1)"
      : `Lezioni da piazzare (${lessons.length})`;

  return (
    <CollapsibleSection
      title={title}
      description={
        placeLessonHrefBase
          ? "Tocca una riga per aprire piazzamento, suggerimenti smart e RITENTA."
          : actor.isStaff && !titularMemberId
            ? "Apri il corso per i dettagli."
            : "Apri il corso per piazzare la lezione."
      }
      defaultOpen={sectionOpen}
    >
      {list}
    </CollapsibleSection>
  );
}
