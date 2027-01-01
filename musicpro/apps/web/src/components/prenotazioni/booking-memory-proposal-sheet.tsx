"use client";

import { useEffect, useMemo, useState } from "react";

import {
  durationOptionsForRoom,
  formatDateItalian,
  formatDurationLabel,
  type MyBandSummary,
  type Room,
} from "@musicpro/database";

import type { BookingMemoryProposal } from "@/lib/booking/resolve-booking-memory-proposal";

type BookingMemoryProposalSheetProps = {
  open: boolean;
  loading: boolean;
  proposal: BookingMemoryProposal | null;
  rooms: Room[];
  bands: MyBandSummary[];
  bandRequired: boolean;
  onClose: () => void;
  onConfirm: (proposal: BookingMemoryProposal) => void;
};

export function BookingMemoryProposalSheet({
  open,
  loading,
  proposal,
  rooms,
  bands,
  bandRequired,
  onClose,
  onConfirm,
}: BookingMemoryProposalSheetProps) {
  const [roomId, setRoomId] = useState("");
  const [date, setDate] = useState("");
  const [preferredTime, setPreferredTime] = useState("18:00");
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [bandId, setBandId] = useState("");

  useEffect(() => {
    if (!proposal) return;
    setRoomId(proposal.roomId);
    setDate(proposal.date);
    setPreferredTime(proposal.preferredTime);
    setDurationMinutes(proposal.durationMinutes);
    setBandId(proposal.bandId ?? "");
  }, [proposal]);

  const selectedRoom = useMemo(
    () => rooms.find((room) => room.id === roomId) ?? null,
    [roomId, rooms],
  );

  const durationOptions = useMemo(() => {
    if (!selectedRoom) return [durationMinutes];
    const opts = durationOptionsForRoom(selectedRoom);
    return opts.length > 0 ? opts : [durationMinutes];
  }, [durationMinutes, selectedRoom]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex min-h-0 min-w-0 max-h-[100dvh] items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="flex min-h-0 min-w-0 w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-memory-proposal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4">
          <h2
            id="booking-memory-proposal-title"
            className="text-base font-semibold text-neutral-900"
          >
            La tua proposta
          </h2>
          <p className="mt-0.5 text-xs text-neutral-600">Modifica e conferma</p>

          {loading || !proposal ? (
            <p className="mt-4 text-sm text-neutral-600">Caricamento…</p>
          ) : (
            <div className="mt-4 space-y-3">
              {proposal.slotHintMessage ? (
                <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-700">
                  {proposal.slotHintMessage}
                </p>
              ) : null}
              {proposal.durationClampedNote ? (
                <p className="text-xs text-amber-800">{proposal.durationClampedNote}</p>
              ) : null}

              <label className="block min-w-0 text-xs font-medium text-neutral-700">
                Sala
                <select
                  value={roomId}
                  onChange={(event) => setRoomId(event.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-2 text-sm"
                >
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block min-w-0 text-xs font-medium text-neutral-700">
                Data
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-2 text-sm"
                />
                {date ? (
                  <span className="mt-0.5 block text-[11px] text-neutral-500">
                    {formatDateItalian(date)}
                  </span>
                ) : null}
              </label>

              <label className="block min-w-0 text-xs font-medium text-neutral-700">
                Orario abituale
                <input
                  type="time"
                  value={preferredTime}
                  onChange={(event) => setPreferredTime(event.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-2 text-sm"
                />
              </label>

              <label className="block min-w-0 text-xs font-medium text-neutral-700">
                Durata
                <select
                  value={durationMinutes}
                  onChange={(event) =>
                    setDurationMinutes(Number(event.target.value))
                  }
                  className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-2 text-sm"
                >
                  {durationOptions.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {formatDurationLabel(minutes)}
                    </option>
                  ))}
                </select>
              </label>

              {bandRequired || bands.length > 0 ? (
                <label className="block min-w-0 text-xs font-medium text-neutral-700">
                  Band{bandRequired ? " *" : ""}
                  <select
                    value={bandId}
                    onChange={(event) => setBandId(event.target.value)}
                    className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-2 text-sm"
                  >
                    <option value="">—</option>
                    {bands.map((band) => (
                      <option key={band.id} value={band.id}>
                        {band.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          )}
        </div>

        <div className="sticky bottom-0 flex min-w-0 flex-wrap gap-2 border-t border-neutral-200 bg-white px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-w-0 flex-1 rounded-xl border border-neutral-300 px-3 py-2.5 text-sm font-semibold text-neutral-800"
          >
            Annulla
          </button>
          <button
            type="button"
            disabled={loading || !proposal || (bandRequired && !bandId)}
            onClick={() => {
              if (!proposal) return;
              onConfirm({
                ...proposal,
                roomId,
                date,
                preferredTime,
                durationMinutes,
                bandId: bandId || null,
                slot:
                  proposal.roomId === roomId &&
                  proposal.date === date &&
                  proposal.durationMinutes === durationMinutes
                    ? proposal.slot
                    : null,
                slotMatched: false,
                slotHintMessage:
                  proposal.roomId === roomId &&
                  proposal.date === date &&
                  proposal.durationMinutes === durationMinutes
                    ? proposal.slotHintMessage
                    : "Verifica sala e orario nel passaggio successivo.",
              });
            }}
            className="btn-brand min-w-0 flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Continua
          </button>
        </div>
      </div>
    </div>
  );
}