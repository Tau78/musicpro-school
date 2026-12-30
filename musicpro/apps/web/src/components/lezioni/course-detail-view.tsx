"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  formatBookingDateTime,
  formatEuro,
  type CourseDetail,
  type CourseKind,
  type Lesson,
} from "@musicpro/database";

import {
  courseKindLabel,
  courseSlotLabel,
  courseStatusClass,
  courseStatusLabel,
  courseTrialBadgeClass,
  courseTrialLabel,
} from "@/components/lezioni/course-labels";
import { CollapsibleSection } from "@/components/admin/collapsible-section";
import { CashCollectionForm } from "@/components/lezioni/cash-collection-form";
import { CourseDeleteButton } from "@/components/lezioni/course-delete-button";
import { CourseEditSection } from "@/components/lezioni/course-edit-section";
import { CourseLifecycleActions } from "@/components/lezioni/course-lifecycle-actions";
import { buildCalendarLessonFromCourse } from "@/components/lezioni/build-calendar-lesson-from-course";
import { LessonCalendarDetailDialog } from "@/components/lezioni/lesson-calendar-detail-dialog";
import { LessonModalDialog } from "@/components/lezioni/lesson-modal-dialog";
import { TransferTitularForm } from "@/components/lezioni/transfer-titular-form";
import { TrialActions } from "@/components/lezioni/trial-actions";
import { CourseEconomicBalance } from "@/components/lezioni/course-economic-balance";
import { CoursePaymentsPanel } from "@/components/lezioni/course-payments-panel";
import { CourseProgrammingPanel } from "@/components/lezioni/course-programming-panel";
import type { CourseLessonProgrammingHint } from "@/components/lezioni/load-course-page-data";

type CourseDetailTab = "panoramica" | "programmazione" | "pagamenti";

function courseDetailTabClass(active: boolean): string {
  return [
    "min-w-0 flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
    active
      ? "bg-white text-[var(--brand)] shadow-sm"
      : "text-neutral-600 hover:text-neutral-900",
  ].join(" ");
}

export function CourseDetailView({
  course,
  lessons,
  programmingHintsByLessonId = {},
  roomsById,
  rooms = [],
  backHref,
  pendingNote = false,
  isStaff = false,
  showPrice = true,
  actorMemberId,
  canCreateCourses = false,
  canReschedule = false,
  canCloseCourses = false,
  teachers = [],
  readOnly = false,
  slotStepMinutes = 15,
  editSubjects = [],
  editPackPrices = [],
  sundayVisible = false,
  gridOpenMinute = 600,
  gridCloseMinute = 1380,
  placeLessonHrefBase,
}: {
  course: CourseDetail;
  lessons: Lesson[];
  programmingHintsByLessonId?: Record<string, CourseLessonProgrammingHint>;
  roomsById: Record<string, string>;
  rooms?: { id: string; name: string }[];
  backHref: string;
  pendingNote?: boolean;
  isStaff?: boolean;
  showPrice?: boolean;
  actorMemberId?: string;
  canCreateCourses?: boolean;
  canReschedule?: boolean;
  canCloseCourses?: boolean;
  teachers?: { id: string; label: string }[];
  /** Coordinatore: stesso dettaglio, nessuna azione. */
  readOnly?: boolean;
  slotStepMinutes?: number;
  editSubjects?: { id: string; name: string }[];
  editPackPrices?: {
    courseKind: CourseKind;
    durationMinutes: number;
    amountEur: number | null;
  }[];
  sundayVisible?: boolean;
  gridOpenMinute?: number;
  gridCloseMinute?: number;
  /** Se omesso: staff → /admin/lezioni/piazza, docente → /lezioni/piazza */
  placeLessonHrefBase?: string;
}) {
  const canMutate = !readOnly && Boolean(actorMemberId);
  const canEditStaff =
    canMutate &&
    isStaff &&
    !course.isTrial &&
    course.status !== "chiuso" &&
    course.status !== "rifiutato";
  const canEditTeacher =
    canMutate &&
    !isStaff &&
    actorMemberId === course.titularMemberId &&
    canReschedule &&
    !course.isTrial &&
    (course.status === "attivo" || course.status === "in_pausa");
  const editGridOpen = gridOpenMinute ?? 600;
  const editGridClose = gridCloseMinute ?? 1380;
  const editSunday = sundayVisible ?? false;
  const resolvedPlaceLessonHrefBase =
    placeLessonHrefBase ?? (isStaff ? "/admin/lezioni/piazza" : "/lezioni/piazza");
  const canPlaceLesson =
    canMutate &&
    course.status === "attivo" &&
    (isStaff ||
      (canReschedule && actorMemberId === course.titularMemberId));
  const router = useRouter();
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<CourseDetailTab>("panoramica");
  const showProgrammingTab = !course.isTrial;
  const showPaymentsTab = !course.isTrial && isStaff && Boolean(actorMemberId);
  const showCloseCourse =
    canMutate &&
    (isStaff || canCloseCourses) &&
    !course.isTrial &&
    (course.status === "attivo" || course.status === "in_pausa") &&
    (course.courseKind === "individuale" || course.courseKind === "online");
  /** Docente: chiusura solo in accordion Ciclo vita in fondo pagina. */
  const showCloseCourseAtTop = showCloseCourse && isStaff;

  const courseDetailBasePath = isStaff
    ? "/admin/lezioni/corsi"
    : "/lezioni/corsi";
  const calendarRooms = useMemo(
    () =>
      rooms.map((room) => ({
        id: room.id,
        name: room.name,
        googleCalendarColorId: null,
      })),
    [rooms],
  );
  const canDragLesson =
    canMutate &&
    (isStaff ||
      (canReschedule && actorMemberId === course.titularMemberId));
  const selectedLesson = selectedLessonId
    ? (lessons.find((row) => row.id === selectedLessonId) ?? null)
    : null;
  const selectedCalendarLesson =
    selectedLesson && actorMemberId
      ? buildCalendarLessonFromCourse(
          selectedLesson,
          course,
          roomsById,
          programmingHintsByLessonId[selectedLesson.id],
        )
      : null;
  const selectedPlaceHref =
    selectedLesson &&
    canPlaceLesson &&
    (selectedLesson.placement === "da_piazzare" ||
      selectedLesson.placement === "da_recuperare")
      ? `${resolvedPlaceLessonHrefBase.replace(/\/$/, "")}/${selectedLesson.id}`
      : null;

  const lessonRowClass =
    "-mx-1.5 flex w-[calc(100%+0.75rem)] flex-wrap items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[var(--brand)]/5";

  const showTransferTitular =
    isStaff &&
    !readOnly &&
    !course.isTrial &&
    Boolean(actorMemberId) &&
    (course.status === "attivo" || course.status === "in_pausa");
  const showCourseDelete =
    isStaff && canMutate && Boolean(actorMemberId) && !course.isTrial;
  const lifecycleLikely =
    canMutate &&
    (isStaff ||
      canCloseCourses ||
      course.status === "attivo" ||
      course.status === "in_pausa");
  const showLifecycleAccordion =
    !course.isTrial &&
    Boolean(actorMemberId) &&
    (showCourseDelete || showTransferTitular || lifecycleLikely);

  return (
    <div className="space-y-4 pb-2">
      <div>
        <Link
          href={backHref}
          className="text-xs font-medium text-[var(--brand)] hover:underline"
        >
          ← Torna ai corsi
        </Link>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold leading-tight text-[var(--brand)] sm:text-2xl">
            {course.name}
          </h2>
          {readOnly ? (
            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800">
              Che coordino
            </span>
          ) : null}
          {course.isTrial ? (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${courseTrialBadgeClass()}`}
            >
              {courseTrialLabel()}
            </span>
          ) : null}
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${courseStatusClass(course.status)}`}
          >
            {courseStatusLabel(course.status)}
          </span>
          {course.courseCode != null ? (
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
              Codice #{course.courseCode}
            </span>
          ) : null}
        </div>
        {showProgrammingTab ? (
          <div
            className="mt-2 flex rounded-lg bg-neutral-100/90 p-0.5"
            role="tablist"
            aria-label="Sezioni corso"
          >
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === "panoramica"}
              className={courseDetailTabClass(detailTab === "panoramica")}
              onClick={() => setDetailTab("panoramica")}
            >
              Panoramica
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === "programmazione"}
              className={courseDetailTabClass(detailTab === "programmazione")}
              onClick={() => setDetailTab("programmazione")}
            >
              Programmazione
            </button>
            {showPaymentsTab ? (
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === "pagamenti"}
                className={courseDetailTabClass(detailTab === "pagamenti")}
                onClick={() => setDetailTab("pagamenti")}
              >
                Pagamenti
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {pendingNote && course.status === "in_attesa" ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 shadow-sm ring-1 ring-amber-100">
          Approva dalla Coda
        </p>
      ) : null}

      {detailTab === "pagamenti" && showPaymentsTab && actorMemberId ? (
        <CoursePaymentsPanel
          courseId={course.id}
          actorMemberId={actorMemberId}
        />
      ) : null}

      {detailTab === "programmazione" && showProgrammingTab ? (
        <section className="rounded-xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-black/5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            Programmazione
          </h3>
          <CourseProgrammingPanel
            lessons={lessons}
            hintsByLessonId={programmingHintsByLessonId}
            courseKind={course.courseKind}
            roomsById={roomsById}
            onLessonClick={
              actorMemberId ? (lessonId) => setSelectedLessonId(lessonId) : undefined
            }
          />
        </section>
      ) : null}

      {detailTab === "panoramica" ? (
        <>
      {!course.isTrial ? <CourseEconomicBalance course={course} /> : null}

      {showCloseCourseAtTop && actorMemberId ? (
        <CourseLifecycleActions
          course={course}
          actorMemberId={actorMemberId}
          isStaff={isStaff}
          canCloseCourses={isStaff || canCloseCourses}
          closeOnly
          hideAccountingPreview
        />
      ) : null}

      {canEditStaff || canEditTeacher ? (
        <CourseEditSection
          course={course}
          mode={canEditStaff ? "staff" : "teacher"}
          actorMemberId={actorMemberId!}
          isStaff={isStaff}
          canReschedule={canReschedule}
          subjects={editSubjects}
          rooms={rooms}
          packPrices={editPackPrices}
          sundayVisible={editSunday}
          gridOpenMinute={editGridOpen}
          gridCloseMinute={editGridClose}
          slotGranularityMinutes={slotStepMinutes}
          showPrice={showPrice}
        />
      ) : (
        <section className="rounded-xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-black/5">
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
            Dettaglio
          </h3>
          <dl className="grid grid-cols-2 gap-3">
            <Row label="Materia" value={course.subjectName ?? "—"} />
            <Row label="Tipo" value={courseKindLabel(course.courseKind)} />
            <Row
              label="Titolare"
              value={
                course.titular
                  ? `${course.titular.lastName} ${course.titular.firstName}`.trim()
                  : "—"
              }
            />
            <Row
              label="Sala"
              value={
                course.courseKind === "online"
                  ? "Online"
                  : course.roomId
                    ? (roomsById[course.roomId] ?? "—")
                    : "—"
              }
            />
            <Row label="Slot" value={courseSlotLabel(course)} />
            <Row label="Inizio" value={course.startsOn} />
            {course.courseKind === "gruppo" ? (
              <Row label="Capienza" value={String(course.maxStudents)} />
            ) : null}
            {showPrice ? (
              <Row label="Prezzo" value={formatEuro(course.priceEur)} />
            ) : null}
            {course.closedOn ? (
              <Row label="Chiuso il" value={course.closedOn} />
            ) : null}
          </dl>
        </section>
      )}

      {readOnly ? (
        <p className="rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-900 shadow-sm ring-1 ring-violet-100">
          Vista coordinatore: puoi consultare il corso, non modificare nulla.
        </p>
      ) : null}

      {course.isTrial && actorMemberId && !readOnly ? (
        <TrialActions
          course={course}
          lessons={lessons}
          rooms={rooms}
          actorMemberId={actorMemberId}
          isStaff={isStaff}
          canCreateCourses={canCreateCourses}
          slotStepMinutes={slotStepMinutes}
        />
      ) : null}

      <section className="rounded-xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-black/5">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
          Iscritti
        </h3>
        {course.enrollments.length === 0 ? (
          <p className="text-sm text-neutral-500">Nessun iscritto.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {course.enrollments.map((enrollment) => (
              <li
                key={enrollment.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
              >
                <span className="font-semibold text-neutral-900">
                  {`${enrollment.lastName} ${enrollment.firstName}`.trim()}
                </span>
                {enrollment.email ? (
                  <span className="text-xs text-neutral-500">
                    {enrollment.email}
                  </span>
                ) : null}
                {enrollment.leftAt ? (
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                    Uscito
                  </span>
                ) : null}
                {canMutate &&
                actorMemberId &&
                !course.isTrial &&
                !enrollment.leftAt &&
                course.status === "attivo" ? (
                  <div className="w-full pt-1.5">
                    <CashCollectionForm
                      enrollmentId={enrollment.id}
                      actorMemberId={actorMemberId}
                      studentLabel={`${enrollment.lastName} ${enrollment.firstName}`.trim()}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <CollapsibleSection
        title="Lezioni"
        description="Dettaglio, presenze e spostamenti."
        defaultOpen={false}
        badge={lessons.length}
        id="corso-lezioni"
      >
        {lessons.length === 0 ? (
          <p className="text-sm text-neutral-500">Nessuna lezione.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {lessons.map((lesson) => {
              const sala =
                course.courseKind === "online"
                  ? "Online"
                  : lesson.roomId
                    ? (roomsById[lesson.roomId] ?? "—")
                    : "—";
              const when =
                lesson.startsAt && lesson.endsAt
                  ? formatBookingDateTime(lesson.startsAt, lesson.endsAt)
                  : "—";
              const unplaced =
                lesson.placement === "da_piazzare" ||
                lesson.placement === "da_recuperare";
              const isRecovery = lesson.placement === "da_recuperare";
              const canOpenDetail = Boolean(actorMemberId);
              const unplacedBadge = unplaced ? (
                <span
                  className={[
                    "rounded-full px-2 py-0.5 text-[11px] font-medium",
                    isRecovery
                      ? "bg-sky-50 text-sky-800"
                      : "bg-amber-50 text-amber-800",
                  ].join(" ")}
                >
                  {isRecovery ? "Da recuperare" : "Da piazzare"}
                </span>
              ) : null;
              const rowInner = (
                <>
                  <span className="w-8 shrink-0 text-neutral-400">
                    #{lesson.sequenceNumber}
                  </span>
                  <span className="min-w-0 flex-1 text-neutral-900">
                    {when}
                  </span>
                  <span className="text-neutral-500">{sala}</span>
                  {unplacedBadge}
                  {lesson.cancelledAt ? (
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                      Annullata
                    </span>
                  ) : null}
                  {isRecovery && lesson.originalStartsAt ? (
                    <span className="text-neutral-500">
                      Originale:{" "}
                      {new Date(lesson.originalStartsAt).toLocaleString(
                        "it-IT",
                        {
                          timeZone: "Europe/Rome",
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        },
                      )}
                    </span>
                  ) : null}
                </>
              );
              return (
                <li key={lesson.id} className="py-2 text-sm">
                  {canOpenDetail ? (
                    <button
                      type="button"
                      onClick={() => setSelectedLessonId(lesson.id)}
                      className={lessonRowClass}
                    >
                      {rowInner}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      {rowInner}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CollapsibleSection>

      {showLifecycleAccordion ? (
        <CollapsibleSection
          title="Ciclo vita"
          description="Pausa, chiusura, titolare, eliminazione."
          defaultOpen={false}
          id="corso-ciclo-vita"
        >
          {canMutate ? (
            <CourseLifecycleActions
              course={course}
              actorMemberId={actorMemberId!}
              isStaff={isStaff}
              canCloseCourses={isStaff || canCloseCourses}
              embedded
              suppressClose={showCloseCourseAtTop}
              hideAccountingPreview
            />
          ) : null}
          {showTransferTitular ? (
            <div
              className={
                canMutate ? "border-t border-neutral-100 pt-3" : undefined
              }
            >
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                Cambio titolare
              </p>
              <TransferTitularForm
                key={course.titularMemberId}
                courseId={course.id}
                currentTitularId={course.titularMemberId}
                actorMemberId={actorMemberId!}
                teachers={teachers}
              />
            </div>
          ) : null}
          {showCourseDelete ? (
            <CourseDeleteButton
              course={course}
              actorMemberId={actorMemberId!}
              backHref={backHref}
              embedded
            />
          ) : null}
        </CollapsibleSection>
      ) : null}
        </>
      ) : null}

      {selectedCalendarLesson && actorMemberId ? (
        <LessonModalDialog
          title="Lezione"
          wide
          onClose={() => setSelectedLessonId(null)}
        >
          <LessonCalendarDetailDialog
            lesson={selectedCalendarLesson}
            memberId={actorMemberId}
            isStaff={isStaff}
            canDrag={canDragLesson}
            rooms={calendarRooms}
            teachers={teachers}
            courseDetailBasePath={courseDetailBasePath}
            placeLessonHref={selectedPlaceHref}
            hideCourseLink
            onClose={() => setSelectedLessonId(null)}
            onSaved={() => {
              router.refresh();
            }}
          />
        </LessonModalDialog>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="truncate text-sm font-semibold text-neutral-900">
        {value}
      </dd>
    </div>
  );
}
