"use client";

import {
  BOOKING_MICROPHONE_COUNTS,
  BOOKING_MICROPHONE_ZERO_NUDGE_IT,
  BOOKING_NOTES_MAX_LENGTH,
  type BookingMicrophoneCount,
} from "@musicpro/database";

export type BookingExtrasFieldsProps = {
  microphoneCount: BookingMicrophoneCount;
  onMicrophoneCountChange: (value: BookingMicrophoneCount) => void;
  notes: string;
  onNotesChange: (value: string) => void;
  /** Se true (es. PROVI DA SOLO), niente avviso su 0 microfoni. */
  skipMicrophoneZeroNudge?: boolean;
  micZeroAcknowledged: boolean;
  onMicZeroAcknowledge: () => void;
  idPrefix?: string;
};

export function BookingExtrasFields({
  microphoneCount,
  onMicrophoneCountChange,
  notes,
  onNotesChange,
  skipMicrophoneZeroNudge = false,
  micZeroAcknowledged,
  onMicZeroAcknowledge,
  idPrefix = "booking",
}: BookingExtrasFieldsProps) {
  const showZeroNudge =
    !skipMicrophoneZeroNudge && microphoneCount === 0 && !micZeroAcknowledged;

  return (
    <div className="mt-4 space-y-3 border-t border-neutral-100 pt-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <label
            htmlFor={`${idPrefix}-microphones`}
            className="block text-xs font-medium text-neutral-600"
          >
            Microfoni
          </label>
          <select
            id={`${idPrefix}-microphones`}
            value={microphoneCount}
            onChange={(e) => {
              const next = Number(e.target.value) as BookingMicrophoneCount;
              onMicrophoneCountChange(next);
            }}
            className="mt-1 max-w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            {BOOKING_MICROPHONE_COUNTS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-neutral-500">
            Quanti microfoni servono per la prova?
          </p>
        </div>
      </div>

      {showZeroNudge ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-950">
          <p>{BOOKING_MICROPHONE_ZERO_NUDGE_IT}</p>
          <button
            type="button"
            onClick={onMicZeroAcknowledge}
            className="mt-2 text-sm font-medium text-[var(--brand)] underline"
          >
            Sì, nessun microfono
          </button>
        </div>
      ) : null}

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-notes`}
          className="block text-xs font-medium text-neutral-600"
        >
          Note per la sala (opzionale)
        </label>
        <textarea
          id={`${idPrefix}-notes`}
          value={notes}
          maxLength={BOOKING_NOTES_MAX_LENGTH}
          rows={2}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="Es. setup batteria, arrivo in ritardo…"
          className="mt-1 w-full max-w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
        />
        <p className="mt-1 text-xs text-neutral-500">
          Visibili alla segreteria e in calendario sala.
        </p>
      </div>
    </div>
  );
}

export function bookingExtrasBlockedReason(params: {
  microphoneCount: number;
  skipMicrophoneZeroNudge?: boolean;
  micZeroAcknowledged: boolean;
}): string | null {
  if (params.skipMicrophoneZeroNudge) return null;
  if (params.microphoneCount !== 0) return null;
  if (params.micZeroAcknowledged) return null;
  return BOOKING_MICROPHONE_ZERO_NUDGE_IT;
}