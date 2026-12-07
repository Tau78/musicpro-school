"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  formatBookingDateTime,
  placeLesson,
  retryPlaceLessonAtPlannedSlot,
  type CourseDetail,
  type Lesson,
  type LessonScheduleActor,
  type PlaceLessonSuggestion,
} from "@musicpro/database";

import { PlaceLessonForm } from "@/components/lezioni/place-lesson-form";
import { createClient } from "@/lib/supabase/client";

function formatWhen(iso: string, endsAt: string): string {
  return formatBookingDateTime(iso, endsAt);
}

export function PlaceLessonWorkspace({
  lesson,
  course,
  rooms,
  actor,
  suggestions,
  slotStepMinutes,
  minDate,
  backHref,
  courseHref,
}: {
  lesson: Lesson;
  course: CourseDetail;
  rooms: { id: string; name: string }[];
  actor: LessonScheduleActor;
  suggestions: PlaceLessonSuggestion[];
  slotStepMinutes: number;
  minDate?: string;
  backHref: string;
  courseHref: string;
}) {
  const router = useRouter();
  const supabase = createClient();
  const online = course.courseKind === "online";
  const isRecovery = lesson.placement === "da_recuperare";
  const defaultRoomId = lesson.roomId ?? course.roomId;

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function applyPlacement(
    startsAt: string,
    roomId: string | null,
    confirmMessage: string,
    busyKey: string,
  ) {
    if (!window.confirm(confirmMessage)) {
      return;
    }
    setBusyId(busyKey);
    setError(null);
    setSuccess(null);
    const result = await placeLesson(supabase, lesson.id, {
      startsAt,
      roomId: online ? null : roomId,
      actor,
    });
    setBusyId(null);
    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile piazzare la lezione.");
      return;
    }
    setSuccess("Lezione piazzata in calendario.");
    router.refresh();
    router.replace(backHref);
  }

  async function handleRetry() {
    setBusyId("retry");
    setError(null);
    setSuccess(null);
    const result = await retryPlaceLessonAtPlannedSlot(
      supabase,
      lesson.id,
      actor,
    );
    setBusyId(null);
    if (!result.success) {
      setError(
        result.errorMessage ??
          "Impossibile piazzare sullo slot pianificato. Prova un suggerimento o scegli manualmente.",
      );
      return;
    }
    setSuccess("Lezione piazzata sullo slot pianificato.");
    router.refresh();
    router.replace(backHref);
  }

  function handleSuggestion(suggestion: PlaceLessonSuggestion) {
    const when = formatWhen(suggestion.startsAt, suggestion.endsAt);
    void applyPlacement(
      suggestion.startsAt,
      suggestion.roomId,
      [
        "Confermi di piazzare la lezione qui?",
        "",
        suggestion.label,
        when,
        "",
        "La sala verrà prenotata e la lezione risulterà in calendario.",
      ].join("\n"),
      suggestion.id,
    );
  }

  const plannedWhen =
    lesson.startsAt && lesson.endsAt
      ? formatWhen(
          lesson.startsAt,
          lesson.endsAt ??
            lesson.startsAt,
        )
      : null;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href={backHref}
          className="text-sm font-medium text-[var(--brand)] hover:underline"
        >
          ← Indietro
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-[var(--brand)] sm:text-2xl">
          Piazza lezione
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          <Link href={courseHref} className="font-medium text-[var(--brand)] hover:underline">
            {course.name}
          </Link>{" "}
          · #{lesson.sequenceNumber}
          {course.titular ? (
            <>
              {" "}
              · {course.titular.lastName} {course.titular.firstName}
            </>
          ) : null}
        </p>
        {plannedWhen ? (
          <p className="mt-2 text-sm text-neutral-700">
            Slot pianificato: <strong>{plannedWhen}</strong>
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </p>
      ) : null}

      {lesson.placement === "da_piazzare" ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busyId != null}
            onClick={() => void handleRetry()}
            className="rounded-lg border border-[var(--brand)] bg-white px-4 py-2 text-sm font-semibold uppercase tracking-wide text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-50"
          >
            {busyId === "retry" ? "…" : "RITENTA"}
          </button>
          <p className="w-full text-xs text-neutral-500">
            Riprova sala e orario del programma corso.
          </p>
        </div>
      ) : null}

      {suggestions.length > 0 ? (
        <section className="rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-3 sm:px-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-violet-900">
            Suggerimenti smart
          </h2>
          <p className="mt-1 text-xs text-violet-800/90">
            Tap su un chip: chiediamo conferma, poi prenotiamo la sala.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <button
                  type="button"
                  disabled={busyId != null}
                  onClick={() => handleSuggestion(suggestion)}
                  className="rounded-full border border-violet-300 bg-white px-3 py-1.5 text-left text-xs font-medium text-violet-950 shadow-sm hover:bg-violet-100 disabled:opacity-50"
                >
                  {suggestion.kind === "same_time_other_room" ? "Sala · " : "Orario · "}
                  {suggestion.label}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-xl border border-neutral-200 bg-white px-3 py-3 shadow-sm sm:px-4">
        <h2 className="mb-3 text-sm font-semibold text-neutral-900">
          {isRecovery ? "Nuova data e ora" : "Scegli sala, data e ora"}
        </h2>
        <PlaceLessonForm
          lessonId={lesson.id}
          rooms={rooms}
          requiresRoom={!online}
          defaultRoomId={defaultRoomId}
          defaultStartsAtIso={lesson.startsAt}
          actor={actor}
          slotStepMinutes={slotStepMinutes}
          minDate={minDate}
          label={isRecovery ? "Nuova data e ora" : undefined}
        />
      </section>
    </div>
  );
}