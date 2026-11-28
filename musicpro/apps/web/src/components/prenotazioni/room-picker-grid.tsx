"use client";

import { useEffect, useState } from "react";

import type { Room } from "@musicpro/database";
import { formatEuro, resolveRoomPhotoUrl } from "@musicpro/database";

import {
  roomCapacityLabel,
  roomVisualFromName,
} from "@/lib/ui/associate-theme";
import { PinchZoomImage } from "@/components/ui/pinch-zoom-image";

type RoomPickerGridProps = {
  rooms: Room[];
  selectedRoomId: string;
  onSelectRoom: (roomId: string) => void;
};

export function RoomPickerGrid({
  rooms,
  selectedRoomId,
  onSelectRoom,
}: RoomPickerGridProps) {
  const [openPhoto, setOpenPhoto] = useState<{
    src: string;
    roomName: string;
  } | null>(null);

  useEffect(() => {
    if (!openPhoto) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenPhoto(null);
    }

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [openPhoto]);

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {rooms.map((room) => {
          const visual = roomVisualFromName(room.name);
          const capacity = roomCapacityLabel(room.name, room.capacity);
          const active = room.id === selectedRoomId;
          const photo = resolveRoomPhotoUrl(room);

          return (
            <div
              key={room.id}
              className={`overflow-hidden rounded-xl border-2 text-center sm:rounded-2xl ${
                active
                  ? "bg-white/90 shadow-sm"
                  : "border-white/70 bg-white/50 hover:bg-white/70"
              }`}
              style={active ? { borderColor: visual.color } : undefined}
            >
              <button
                type="button"
                onClick={() => setOpenPhoto({ src: photo, roomName: room.name })}
                className="group relative block aspect-[4/3] w-full touch-manipulation overflow-hidden bg-neutral-100"
                aria-label={`Apri la foto di ${room.name} a schermo intero`}
              >
                <img
                  src={photo}
                  alt={room.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                />
                <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-medium text-white">
                  Ingrandisci
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectRoom(room.id)}
                className="flex w-full touch-manipulation flex-col items-center px-1.5 py-2 text-center sm:px-2 sm:py-2.5"
                aria-pressed={active}
              >
                <span className="text-xs font-semibold text-[var(--brand)] sm:text-sm">
                  {room.name.replace(/^Sala\s+/i, "")}
                </span>
                {capacity ? (
                  <span className="mt-0.5 text-[10px] leading-tight text-neutral-500">
                    {capacity}
                  </span>
                ) : null}
                <span className="mt-1 text-[11px] text-neutral-600 sm:text-xs">
                  {formatEuro(room.hourly_rate_eur)}/h
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {openPhoto ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Foto di ${openPhoto.roomName}`}
          className="fixed inset-0 z-[100] flex min-h-0 min-w-0 max-h-[100dvh] max-w-full flex-col bg-black/92 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-4"
          onClick={() => setOpenPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setOpenPhoto(null)}
            className="absolute right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-10 min-h-[44px] rounded-full bg-white/15 px-4 py-2 text-sm font-medium text-white backdrop-blur touch-manipulation hover:bg-white/25"
            aria-label="Chiudi foto"
          >
            Chiudi
          </button>
          <PinchZoomImage
            key={openPhoto.src}
            src={openPhoto.src}
            alt={openPhoto.roomName}
            className="h-full w-full"
          />
        </div>
      ) : null}
    </>
  );
}
