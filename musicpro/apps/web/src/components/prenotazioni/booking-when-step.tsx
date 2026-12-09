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

const fieldClass =
  "mt-1 block w-full min-w-0 max-w-full box-border rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-sm touch-manipulation focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]";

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
    <section className="glass-card min-w-0 max-w-full overflow-x-clip space-y-4 p-4 sm:p-5">
      <div className="min-w-0">
        <h2 className="text-base font-medium text-[var(--brand)] sm:text-lg">
          Quando vuoi suonare?
        </h2>
        <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
          Scegli giorno e fascia oraria: al passo dopo vedrai solo le sale libere
          (con un po&apos; di flessibilità se serve).
        </p>
      </div>

      <div className="grid min-w-0 max-w-full grid-cols-1 gap-3">
        <label className="block min-w-0 max-w-full">
          <span className="text-xs font-medium text-neutral-600">Data</span>
          <input
            id="smart-date"
            type="date"
            value={selectedDate}
            min={minDate}
            onChange={(e) => onDateChange(e.target.value)}
            className={fieldClass}
          />
          <span className="mt-0.5 block text-xs capitalize text-neutral-500">
            {formatDateItalian(selectedDate)}
          </span>
        </label>
        <label className="block min-w-0 max-w-full">
          <span className="text-xs font-medium text-neutral-600">
            Ora desiderata
          </span>
          <input
            type="time"
            value={preferredTime}
            onChange={(e) => onPreferredTimeChange(e.target.value)}
            className={fieldClass}
          />
        </label>
      </div>

      <label className="block min-w-0 max-w-full">
        <span className="text-xs font-medium text-neutral-600">Flessibilità</span>
        <select
          value={String(flexMinutes)}
          onChange={(e) =>
            onFlexMinutesChange(Number(e.target.value) as BookingFlexMinutes)
          }
          className={fieldClass}
        >
          {FLEX_OPTIONS.map((opt) => (
            <option key={opt.value} value={String(opt.value)}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <label className="block min-w-0 max-w-full">
        <span className="text-xs font-medium text-neutral-600">Durata prova</span>
        <select
          value={String(durationMinutes)}
          onChange={(e) => onDurationChange(Number(e.target.value))}
          className={fieldClass}
        >
          {durationOptions.map((minutes) => (
            <option key={minutes} value={String(minutes)}>
              {formatDurationLabel(minutes)}
              {selectedRoom
                ? ` · ${formatEuro(calculateBookingPrice(selectedRoom, minutes))}`
                : ""}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={onContinue}
        className="w-full min-w-0 rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 sm:w-auto"
      >
        Vedi sale libere
      </button>
    </section>
  );
}