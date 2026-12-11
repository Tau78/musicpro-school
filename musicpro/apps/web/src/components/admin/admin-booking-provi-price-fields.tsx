"use client";

import { formatEuro, type Room } from "@musicpro/database";

type AdminBookingProviPriceFieldsProps = {
  proviDaSolo: boolean;
  onProviDaSoloChange: (value: boolean) => void;
  selectedRoom: Room | null;
  durationMinutes: number;
  computedPrice: number;
  totalPriceEur: string;
  onTotalPriceEurChange: (value: string) => void;
  onApplyComputedPrice: () => void;
  idPrefix?: string;
};

export function AdminBookingProviPriceFields({
  proviDaSolo,
  onProviDaSoloChange,
  selectedRoom,
  durationMinutes,
  computedPrice,
  totalPriceEur,
  onTotalPriceEurChange,
  onApplyComputedPrice,
  idPrefix = "admin-booking",
}: AdminBookingProviPriceFieldsProps) {
  const proviEnabled =
    selectedRoom?.provi_da_solo_enabled ?? false;
  const hourlyDiscount = selectedRoom?.provi_da_solo_discount_eur ?? 0;

  return (
    <div className="space-y-3">
      {proviEnabled ? (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-3 text-sm">
          <input
            type="checkbox"
            checked={proviDaSolo}
            onChange={(e) => onProviDaSoloChange(e.target.checked)}
            className="mt-0.5 rounded border-neutral-300"
          />
          <span>
            <span className="font-medium text-neutral-900">Provo da solo</span>
            {hourlyDiscount > 0 ? (
              <span className="mt-0.5 block text-neutral-600">
                Sconto {formatEuro(hourlyDiscount)}/ora sulla sala
                {durationMinutes > 0
                  ? ` (su ${durationMinutes} min → ${formatEuro(computedPrice)} da tariffa)`
                  : ""}
              </span>
            ) : null}
          </span>
        </label>
      ) : (
        <p className="text-xs text-neutral-500">
          Questa sala non abilita «Provo da solo».
        </p>
      )}

      <div className="min-w-0">
        <label
          htmlFor={`${idPrefix}-total`}
          className="block text-sm font-medium text-neutral-700"
        >
          Importo totale (€)
        </label>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <input
            id={`${idPrefix}-total`}
            type="number"
            min={0}
            step={0.01}
            inputMode="decimal"
            value={totalPriceEur}
            onChange={(e) => onTotalPriceEurChange(e.target.value)}
            className="w-full min-w-0 max-w-[10rem] rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={onApplyComputedPrice}
            className="text-sm font-medium text-[var(--brand)] underline"
          >
            Da tariffa ({formatEuro(computedPrice)})
          </button>
        </div>
        <p className="mt-1 text-xs text-neutral-500">
          L&apos;admin può impostare un importo diverso dalla tariffa automatica.
        </p>
      </div>
    </div>
  );
}

export function parseAdminTotalPriceEur(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return null;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}