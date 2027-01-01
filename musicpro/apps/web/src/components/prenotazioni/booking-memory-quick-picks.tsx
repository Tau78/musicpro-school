"use client";

import type { BookingMemoryRoomHint } from "@musicpro/database";

export function bookingMemoryHintKey(hint: BookingMemoryRoomHint): string {
  return `${hint.roomId}-${hint.lastBooking.weekdayRome}`;
}

type BookingMemoryQuickPicksProps = {
  rooms: BookingMemoryRoomHint[];
  loading: boolean;
  error: string | null;
  resolving: boolean;
  onRetry: () => void;
  onSelect: (hint: BookingMemoryRoomHint) => void;
};

function MemoryChip({
  hint,
  disabled,
  onSelect,
}: {
  hint: BookingMemoryRoomHint;
  disabled: boolean;
  onSelect: (hint: BookingMemoryRoomHint) => void;
}) {
  const { lastBooking, roomName, bookingCount } = hint;
  const habitLine = `${lastBooking.weekdayLabelIt} · ${roomName} · ~${lastBooking.preferredTimeRome}`;

  return (
    <li className="min-w-0 shrink-0 snap-start">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(hint)}
        className="max-w-[min(100%,20rem)] rounded-xl border-2 border-[var(--brand)] bg-white px-3 py-2 text-left text-xs font-medium text-neutral-900 shadow-sm transition hover:bg-neutral-50 disabled:opacity-60"
      >
        <span className="block font-semibold text-[var(--brand)]">{habitLine}</span>
        {bookingCount >= 2 ? (
          <span className="mt-0.5 block text-[11px] text-neutral-600">
            Prenotata {bookingCount} volte
          </span>
        ) : null}
      </button>
    </li>
  );
}

export function BookingMemoryQuickPicks({
  rooms,
  loading,
  error,
  resolving,
  onRetry,
  onSelect,
}: BookingMemoryQuickPicksProps) {
  if (!loading && !error && rooms.length === 0) {
    return null;
  }

  return (
    <section
      className="mb-3 min-w-0 max-w-full rounded-2xl border border-neutral-200 bg-neutral-50/80 px-3 py-3"
      aria-label="Le tue sale"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
        Le tue sale
      </p>

      {loading && rooms.length === 0 ? (
        <p className="mt-2 text-xs text-neutral-600">Caricamento…</p>
      ) : null}

      {error ? (
        <ErrorRow error={error} onRetry={onRetry} />
      ) : null}

      {rooms.length > 0 ? (
        <ul className="mt-2 flex min-w-0 max-w-full snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
          {rooms.map((hint) => (
            <MemoryChip
              key={bookingMemoryHintKey(hint)}
              hint={hint}
              disabled={resolving}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function ErrorRow({
  error,
  onRetry,
}: {
  error: string;
  onRetry: () => void;
}) {
  return (
    <div className="mt-2 flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs text-neutral-700">
      <p className="min-w-0 flex-1">{error}</p>
      <button
        type="button"
        onClick={onRetry}
        className="btn-brand shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
      >
        Riprova
      </button>
    </div>
  );
}