"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  retryPlaceLessonAtPlannedSlot,
  type LessonPlacement,
  type LessonScheduleActor,
} from "@musicpro/database";

import { PlaceLessonForm } from "@/components/lezioni/place-lesson-form";
import { createClient } from "@/lib/supabase/client";

const chipButtonClass =
  "rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/40";

export function UnplacedLessonActions({
  lessonId,
  placement,
  startsAt,
  rooms,
  requiresRoom,
  defaultRoomId,
  actor,
  slotStepMinutes = 15,
  minDate,
  placeLabel,
  canPlace,
  showRetry = true,
  inline = true,
}: {
  lessonId: string;
  placement: LessonPlacement;
  startsAt: string | null;
  rooms: { id: string; name: string }[];
  requiresRoom: boolean;
  defaultRoomId: string | null;
  actor: LessonScheduleActor;
  slotStepMinutes?: number;
  minDate?: string;
  placeLabel?: string;
  canPlace: boolean;
  showRetry?: boolean;
  inline?: boolean;
}) {
  const router = useRouter();
  const supabase = createClient();

  const isRecovery = placement === "da_recuperare";
  const isUnplaced = placement === "da_piazzare" || isRecovery;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [retryBusy, setRetryBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  if (!isUnplaced) {
    return null;
  }

  async function handleRetry() {
    setRetryBusy(true);
    setRetryError(null);
    const result = await retryPlaceLessonAtPlannedSlot(
      supabase,
      lessonId,
      actor,
    );
    setRetryBusy(false);
    if (!result.success) {
      setRetryError(result.errorMessage ?? "Impossibile piazzare la lezione.");
      return;
    }
    router.refresh();
  }

  function togglePicker() {
    if (!canPlace) return;
    setPickerOpen((open) => !open);
  }

  const chip =
    placement === "da_piazzare" ? (
      <button
        type="button"
        disabled={!canPlace}
        onClick={togglePicker}
        aria-expanded={pickerOpen}
        className={[
          chipButtonClass,
          "bg-amber-50 text-amber-800",
          canPlace ? "hover:bg-amber-100" : "cursor-default opacity-80",
        ].join(" ")}
      >
        Da piazzare{canPlace ? (pickerOpen ? " ▴" : " ▾") : ""}
      </button>
    ) : isRecovery ? (
      <button
        type="button"
        disabled={!canPlace}
        onClick={togglePicker}
        aria-expanded={pickerOpen}
        className={[
          chipButtonClass,
          "bg-sky-50 text-sky-800",
          canPlace ? "hover:bg-sky-100" : "cursor-default opacity-80",
        ].join(" ")}
      >
        Da recuperare{canPlace ? (pickerOpen ? " ▴" : " ▾") : ""}
      </button>
    ) : null;

  const retryButton =
    placement === "da_piazzare" && canPlace && showRetry ? (
      <button
        type="button"
        disabled={retryBusy}
        onClick={() => void handleRetry()}
        className="rounded-md border border-[var(--brand)]/30 bg-white px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-50"
      >
        {retryBusy ? "…" : "RITENTA"}
      </button>
    ) : null;

  const picker =
    pickerOpen && canPlace ? (
      <div className={inline ? "w-full basis-full" : undefined}>
        <PlaceLessonForm
          lessonId={lessonId}
          rooms={rooms}
          requiresRoom={requiresRoom}
          defaultRoomId={defaultRoomId}
          defaultStartsAtIso={startsAt}
          actor={actor}
          slotStepMinutes={slotStepMinutes}
          minDate={minDate}
          label={placeLabel}
          onPlaced={() => setPickerOpen(false)}
        />
      </div>
    ) : null;

  if (inline) {
    return (
      <>
        {chip}
        {retryButton}
        {inline && retryError ? (
          <span className="w-full basis-full rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700">
            {retryError}
          </span>
        ) : null}
        {picker}
      </>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {chip}
        {retryButton}
      </div>
      {retryError ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {retryError}
        </p>
      ) : null}
      {picker}
    </div>
  );
}