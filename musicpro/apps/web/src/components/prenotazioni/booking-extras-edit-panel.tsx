"use client";

import { useMemo, useState } from "react";

import {
  type BookingWithRoom,
  type BookingSettings,
  type BookingMicrophoneCount,
  canModifyBooking,
  updateBookingExtras,
} from "@musicpro/database";
import { mapUserFacingError } from "@musicpro/shared";

import { createClient } from "@/lib/supabase/client";
import {
  BookingExtrasFields,
  bookingExtrasBlockedReason,
} from "@/components/prenotazioni/booking-extras-fields";

type BookingExtrasEditPanelProps = {
  booking: BookingWithRoom;
  settings: BookingSettings;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
  onCalendarSync: (bookingId: string) => void;
};

export function BookingExtrasEditPanel({
  booking,
  settings,
  onSuccess,
  onError,
  onCalendarSync,
}: BookingExtrasEditPanelProps) {
  const supabase = useMemo(() => createClient(), []);
  const editable = canModifyBooking(booking, settings);

  const initialMic = Math.min(
    4,
    Math.max(0, booking.microphone_count ?? 1),
  ) as BookingMicrophoneCount;

  const [open, setOpen] = useState(false);
  const [microphoneCount, setMicrophoneCount] =
    useState<BookingMicrophoneCount>(initialMic);
  const [notes, setNotes] = useState(booking.notes ?? "");
  const [micZeroAcknowledged, setMicZeroAcknowledged] = useState(
    (booking.microphone_count ?? 1) === 0,
  );
  const [submitting, setSubmitting] = useState(false);

  const skipMicNudge = Boolean(booking.provi_da_solo);

  if (!editable) return null;

  async function handleSave() {
    const blocked = bookingExtrasBlockedReason({
      microphoneCount,
      skipMicrophoneZeroNudge: skipMicNudge,
      micZeroAcknowledged,
    });
    if (blocked) {
      onError(blocked);
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      const result = await updateBookingExtras(supabase, booking.id, {
        microphoneCount,
        notes,
      });
      if (!result.success) {
        onError(result.errorMessage ?? "Salvataggio non riuscito.");
        return;
      }
      setOpen(false);
      onCalendarSync(booking.id);
      onSuccess("Microfoni e note aggiornati.");
    } catch (err) {
      onError(
        mapUserFacingError(
          err instanceof Error ? err.message : "",
          "Salvataggio non riuscito.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-[var(--brand)] underline"
      >
        Microfoni e note
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <BookingExtrasFields
        idPrefix={`extras-${booking.id}`}
        microphoneCount={microphoneCount}
        onMicrophoneCountChange={(value) => {
          setMicrophoneCount(value);
          setMicZeroAcknowledged(false);
        }}
        notes={notes}
        onNotesChange={setNotes}
        skipMicrophoneZeroNudge={skipMicNudge}
        micZeroAcknowledged={micZeroAcknowledged}
        onMicZeroAcknowledge={() => setMicZeroAcknowledged(true)}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleSave()}
          className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
        >
          {submitting ? "Salvataggio…" : "Salva"}
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            setOpen(false);
            setMicrophoneCount(initialMic);
            setNotes(booking.notes ?? "");
            setMicZeroAcknowledged((booking.microphone_count ?? 1) === 0);
          }}
          className="text-sm text-neutral-600 underline"
        >
          Annulla
        </button>
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Modificabile fino a {settings.modifyMinHours} ore prima dell&apos;inizio.
        Attuale: {booking.microphone_count ?? 0} microfoni
        {booking.notes ? ` · note presenti` : ""}
      </p>
    </div>
  );
}