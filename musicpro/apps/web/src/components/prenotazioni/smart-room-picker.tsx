"use client";

import type { Room } from "@musicpro/database";
import { formatEuro, resolveRoomPhotoUrl } from "@musicpro/database";

import {
  roomCapacityLabel,
  roomVisualFromName,
} from "@/lib/ui/associate-theme";

type SmartRoomPickerProps = {
  rooms: Room[];
  selectedRoomId: string;
  loading: boolean;
  hintByRoomId: Record<string, string>;
  disabledRoomIds: ReadonlySet<string>;
  onSelectRoom: (roomId: string) => void;
};

export function SmartRoomPicker({
  rooms,
  selectedRoomId,
  loading,
  hintByRoomId,
  disabledRoomIds,
  onSelectRoom,
}: SmartRoomPickerProps) {
  if (loading) {
    return (
      <p className="glass-card p-4 text-sm text-neutral-600">
        Controllo disponibilità su tutte le sale…
      </p>
    );
  }

  const sorted = [...rooms].sort((a, b) => {
    const aOff = disabledRoomIds.has(a.id) ? 1 : 0;
    const bOff = disabledRoomIds.has(b.id) ? 1 : 0;
    return aOff - bOff;
  });

  return (
    <section className="glass-card space-y-3 p-4 sm:p-5">
      <div>
        <h2 className="text-base font-medium text-[var(--brand)] sm:text-lg">
          Sale libere
        </h2>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          Tocca una sala con fascia disponibile; se ce n&apos;è più di una potrai
          scegliere l&apos;orario preciso.
        </p>
      </div>

      <ul className="space-y-2">
        {sorted.map((room) => {
          const visual = roomVisualFromName(room.name);
          const disabled = disabledRoomIds.has(room.id);
          const active = room.id === selectedRoomId && !disabled;
          const hint = hintByRoomId[room.id] ?? "";
          const photo = resolveRoomPhotoUrl(room);

          return (
            <li key={room.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onSelectRoom(room.id)}
                className={`flex w-full min-w-0 max-w-full items-center gap-3 rounded-xl border-2 p-2 text-left transition sm:p-2.5 ${
                  disabled
                    ? "cursor-not-allowed border-neutral-100 bg-neutral-50 opacity-60"
                    : active
                      ? "bg-white shadow-sm"
                      : "border-white/80 bg-white/70 hover:bg-white"
                }`}
                style={
                  active && !disabled ? { borderColor: visual.color } : undefined
                }
              >
                <img
                  src={photo}
                  alt=""
                  className="h-14 w-20 shrink-0 rounded-lg object-cover sm:h-16 sm:w-24"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-neutral-900">
                    {room.name}
                  </span>
                  <span className="mt-0.5 block text-xs text-neutral-600">
                    {roomCapacityLabel(room.name, room.capacity)} ·{" "}
                    {formatEuro(room.hourly_rate_eur)}/h
                  </span>
                  <span
                    className={`mt-1 block text-xs font-medium ${
                      disabled ? "text-neutral-500" : "text-[var(--brand)]"
                    }`}
                  >
                    {hint}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}