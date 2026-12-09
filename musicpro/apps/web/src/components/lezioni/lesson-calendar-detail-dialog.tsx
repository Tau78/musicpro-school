"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import {
  moveLesson,
  requestLessonMove,
  romeLocalInputToUtcIso,
  transferCourseTitular,
  utcIsoToRomeLocalInput,
} from "@musicpro/database";

import { LessonAttendancePanel } from "@/components/lezioni/lesson-attendance-panel";
import type { CalendarLesson } from "@/components/lezioni/lessons-calendar";
import type { CalendarRoomOption } from "@/lib/lezioni/calendar-room-options";
import { createClient } from "@/lib/supabase/client";

const fieldClass =
  "mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)] disabled:bg-neutral-50 disabled:text-neutral-500";

export function LessonCalendarDetailDialog({
  lesson,
  memberId,
  isStaff,
  canDrag,
  rooms,
  teachers,
  courseDetailBasePath,
  placeLessonHref,
  hideCourseLink = false,
  onClose,
  onSaved,
}: {
  lesson: CalendarLesson;
  memberId: string;
  isStaff: boolean;
  canDrag: boolean;
  rooms: CalendarRoomOption[];
  teachers: { id: string; label: string }[];
  courseDetailBasePath: string;
  placeLessonHref?: string | null;
  hideCourseLink?: boolean;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const titularId = lesson.titularMemberId ?? "";

  const [startsLocal, setStartsLocal] = useState(
    lesson.startsAt
      ? utcIsoToRomeLocalInput(lesson.startsAt)
      : "",
  );
  const [roomId, setRoomId] = useState(lesson.roomId ?? "");
  const [teacherId, setTeacherId] = useState(titularId);
  const [note, setNote] = useState("");
  const [notifyTeacher, setNotifyTeacher] = useState(true);
  const [notifyFamily, setNotifyFamily] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showRoom = lesson.courseKind !== "online" && rooms.length > 0;
  const showTeacher = isStaff && teachers.length > 0;
  const unplaced =
    lesson.placement === "da_piazzare" ||
    lesson.placement === "da_recuperare";
  const canEditSchedule =
    canDrag && !lesson.hasAttendance && lesson.placement === "scheduled";
  const canRequestMove =
    !canDrag && !lesson.hasAttendance && lesson.placement === "scheduled";
  const showAttendance =
    lesson.placement === "scheduled" && Boolean(lesson.startsAt);

  const titleLabel =
    lesson.courseName.trim() ||
    lesson.studentNames[0] ||
    "Lezione";

  async function persist(scope: "this" | "future") {
    setError(null);
    if (!startsLocal) {
      setError("Inserisci data e ora.");
      return;
    }

    let startsAt: string;
    try {
      startsAt = romeLocalInputToUtcIso(startsLocal);
    } catch {
      setError("Data e ora non valide.");
      return;
    }

    const scheduleChanged =
      startsAt !== lesson.startsAt || roomId !== (lesson.roomId ?? "");
    const teacherChanged =
      isStaff && teacherId.length > 0 && teacherId !== titularId;

    if (!scheduleChanged && !teacherChanged) {
      onClose();
      return;
    }
    if (scheduleChanged && lesson.hasAttendance) {
      setError(
        "Presenze già segnate: sblocca prima di cambiare data o sala.",
      );
      return;
    }

    setBusy(true);
    try {
      if (teacherChanged) {
        const transferred = await transferCourseTitular(
          supabase,
          lesson.courseId,
          teacherId,
          { memberId, isStaff: true },
        );
        if (!transferred.success) {
          setError(
            transferred.errorMessage ?? "Impossibile cambiare il docente.",
          );
          return;
        }
      }

      if (scheduleChanged) {
        if (canEditSchedule) {
          const result = await moveLesson(supabase, lesson.id, {
            startsAt,
            roomId: showRoom ? roomId || null : null,
            scope,
            notifyTeacher,
            notifyFamily,
            actor: {
              memberId,
              isStaff,
              canReschedule: canDrag,
            },
          });
          if (!result.success) {
            setError(
              result.errorMessage ?? "Impossibile aggiornare la lezione.",
            );
            return;
          }
          if (result.warnings?.length) {
            window.alert(result.warnings.join("\n"));
          }
        } else if (canRequestMove) {
          const result = await requestLessonMove(supabase, {
            lessonId: lesson.id,
            startsAt,
            roomId: showRoom ? roomId || null : null,
            scope,
            note,
            createdBy: memberId,
          });
          if (!result.success) {
            setError(
              result.errorMessage ?? "Impossibile inviare la richiesta.",
            );
            return;
          }
        }
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Operazione non riuscita.",
      );
    } finally {
      setBusy(false);
    }
  }

  const seriesChoice =
    canEditSchedule &&
    !lesson.hasAttendance &&
    lesson.courseStatus === "attivo" &&
    (startsLocal !==
      (lesson.startsAt ? utcIsoToRomeLocalInput(lesson.startsAt) : "") ||
      roomId !== (lesson.roomId ?? ""));

  return (
  <>
      <p className="text-sm text-neutral-600">
        #{lesson.sequenceNumber} {titleLabel}
      </p>

      {unplaced ? (
        <div className="mt-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p>
            {lesson.placement === "da_recuperare"
              ? "Lezione da recuperare: scegli data e sala."
              : "Lezione da piazzare: conferma data e sala in calendario."}
          </p>
          {placeLessonHref ? (
            <Link
              href={placeLessonHref}
              className="inline-flex rounded-lg border border-[var(--brand)] bg-white px-3 py-1.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5"
            >
              Piazza lezione
            </Link>
          ) : null}
        </div>
      ) : null}

      {lesson.hasAttendance && !isStaff ? (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Presenze già segnate: puoi modificarle se il mese è aperto e sei nei
          14 giorni. Per spostare la lezione serve lo sblocco in segreteria.
        </p>
      ) : null}
      {lesson.hasAttendance && isStaff ? (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Presenze già segnate: sblocca prima di cambiare data o sala. Puoi
          ancora cambiare il docente titolare.
        </p>
      ) : null}

      {(canEditSchedule ||
        canRequestMove ||
        (isStaff && showTeacher && lesson.hasAttendance)) ? (
        <div className="mt-3 space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/80 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Calendario
          </p>
          <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-2">
            {canEditSchedule || canRequestMove ? (
              <label className="min-w-0 max-w-full text-xs font-medium text-neutral-600 sm:col-span-2">
                Data e ora
                <input
                  type="datetime-local"
                  value={startsLocal}
                  disabled={busy || lesson.hasAttendance}
                  onChange={(event) => setStartsLocal(event.target.value)}
                  className={fieldClass}
                />
              </label>
            ) : null}
            {showRoom && (canEditSchedule || canRequestMove) ? (
              <label className="min-w-0 max-w-full text-xs font-medium text-neutral-600">
                Sala
                <select
                  value={roomId}
                  disabled={busy || lesson.hasAttendance}
                  onChange={(event) => setRoomId(event.target.value)}
                  className={fieldClass}
                >
                  <option value="">—</option>
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {showTeacher ? (
              <label
                className={`min-w-0 max-w-full text-xs font-medium text-neutral-600 ${
                  showRoom && (canEditSchedule || canRequestMove)
                    ? ""
                    : "sm:col-span-2"
                }`}
              >
                Docente
                <select
                  value={teacherId}
                  disabled={busy}
                  onChange={(event) => setTeacherId(event.target.value)}
                  className={fieldClass}
                >
                  {teachers.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          {showTeacher && teacherId !== titularId ? (
            <p className="text-xs text-neutral-600">
              Il nuovo docente diventa titolare del corso (anche le lezioni
              future).
            </p>
          ) : null}
          {canEditSchedule && !lesson.hasAttendance ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <label className="inline-flex items-center gap-1.5 text-xs text-neutral-800">
                <input
                  type="checkbox"
                  checked={notifyTeacher}
                  disabled={busy}
                  onChange={(event) => setNotifyTeacher(event.target.checked)}
                />
                Avvisa docente
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-neutral-800">
                <input
                  type="checkbox"
                  checked={notifyFamily}
                  disabled={busy}
                  onChange={(event) => setNotifyFamily(event.target.checked)}
                />
                Avvisa famiglia
              </label>
            </div>
          ) : null}
          {canRequestMove ? (
            <label className="block text-xs font-medium text-neutral-600">
              Nota per la segreteria
              <textarea
                value={note}
                disabled={busy}
                rows={2}
                onChange={(event) => setNote(event.target.value)}
                className={fieldClass}
              />
            </label>
          ) : null}
          {error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <div className="flex min-w-0 max-w-full flex-wrap gap-2">
            {seriesChoice ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void persist("this")}
                  className="rounded-lg border border-[var(--brand)] px-3 py-1.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-50"
                >
                  {busy ? "Salvo…" : "Salva solo questa"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void persist("future")}
                  className="btn-brand rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  {busy ? "Salvo…" : "Salva e successive"}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void persist("this")}
                className="btn-brand rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50"
              >
                {busy
                  ? "Salvo…"
                  : canRequestMove
                    ? "Invia richiesta"
                    : "Salva"}
              </button>
            )}
            {!hideCourseLink ? (
              <Link
                href={`${courseDetailBasePath}/${lesson.courseId}`}
                className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-white"
              >
                Apri corso
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      {showAttendance ? (
        <div className="mt-4 border-t border-neutral-200 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Registro
          </p>
          <div className="mt-2">
            <LessonAttendancePanel
              lessonId={lesson.id}
              actorMemberId={memberId}
              isStaff={isStaff}
              onSaved={() => void onSaved()}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}