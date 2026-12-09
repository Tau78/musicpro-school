"use client";

import {
  calculateBookingPrice,
  formatDateItalian,
  formatDurationLabel,
  formatEuro,
  type Room,
} from "@musicpro/database";

import type { BookingFlexMinutes } from "@/lib/booking/smart-slot-search";

const FLEX_OPTIONS: { value: BookingFlexMinutes; label: string }[] = [
  { value: 30, label: "±30 min" },
  { value: 60, label: "±1 h" },
  { value: 120, label: "±2 h" },
  { value: 0, label: "Tutto il giorno" },
];

type BookingWhenStepProps = {
  selectedDate: string;
  onDateChange: (date: string) => void;
  preferredTime: string;
  onPreferredTimeChange: (time: string) => void;
  flexMinutes: BookingFlexMinutes;
  onFlexMinutesChange: (flex: BookingFlexMinutes) => void;
  durationMinutes: number;
  durationOptions: number[];
  selectedRoom: Room | null;
  onDurationChange: (minutes: number) => void;
  minDate: string;
  onContinue: () => void;
};

export function BookingWhenStep({
  selectedDate,
  onDateChange,
  preferredTime,
  onPreferredTimeChange,
  flexMinutes,
  onFlexMinutesChange,
  durationMinutes,
  durationOptions,
  selectedRoom,
  onDurationChange,
  minDate,
  onContinue,
}: BookingWhenStepProps) {
  return (
    <section className="glass-card space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="text-base font-medium text-[var(--brand)] sm:text-lg">
          Quando vuoi suonare?
        </h2>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          Scegli giorno e fascia oraria: al passo dopo vedrai solo le sale libere
          (con un po&apos; di flessibilità se serve).
        </p>
      </div>

      <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="min-w-0 max-w-full sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-neutral-600">
            Data
          </span>
          <input
            id="smart-date"
            type="date"
            value={selectedDate}
            min={minDate}
            onChange={(e) => onDateChange(e.target.value)}
            className="block w-full min-w-0 max-w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm touch-manipulation"
          />
          <span className="mt-0.5 block text-xs capitalize text-neutral-500">
            {formatDateItalian(selectedDate)}
          </span>
        </label>
        <label className="min-w-0 max-w-full sm:max-w-[11rem]">
          <span className="mb-1 block text-xs font-medium text-neutral-600">
            Ora desiderata
          </span>
          <input
            type="time"
            value={preferredTime}
            onChange={(e) => onPreferredTimeChange(e.target.value)}
            className="block w-full min-w-0 max-w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm touch-manipulation"
          />
        </label>
      </div>

      <div className="flex min-w-0 max-w-full flex-wrap gap-1.5">
        <span className="w-full text-xs font-medium text-neutral-600">
          Flessibilità
        </span>
        {FLEX_OPTIONS.map((opt) => {
          const active = flexMinutes === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onFlexMinutesChange(opt.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium sm:text-sm ${
                active
                  ? "bg-[var(--brand)] text-white"
                  : "border border-neutral-200 bg-white text-neutral-700"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-medium text-neutral-600">
          Durata prova
        </span>
        <div className="flex flex-wrap gap-1.5">
          {durationOptions.map((minutes) => {
            const active = minutes === durationMinutes;
            return (
              <button
                key={minutes}
                type="button"
                onClick={() => onDurationChange(minutes)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium sm:text-sm ${
                  active
                    ? "bg-[var(--brand)] text-white"
                    : "border border-neutral-200 bg-white/80 text-neutral-700"
                }`}
              >
                {formatDurationLabel(minutes)}
                {selectedRoom
                  ? ` · ${formatEuro(calculateBookingPrice(selectedRoom, minutes))}`
                  : null}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
      >
        Vedi sale libere
      </button>
    </section>
  );
}