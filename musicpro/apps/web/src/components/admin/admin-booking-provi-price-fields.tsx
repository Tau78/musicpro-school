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
  /** Dialog calendario staff: una riga compatta. */
  dense?: boolean;
  slotWarning?: string | null;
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
  dense = false,
  slotWarning = null,
}: AdminBookingProviPriceFieldsProps) {
  const proviEnabled =
    selectedRoom?.provi_da_solo_enabled ?? false;
  const hourlyDiscount = selectedRoom?.provi_da_solo_discount_eur ?? 0;

  const proviHint =
    hourlyDiscount > 0
      ? `Sconto ${formatEuro(hourlyDiscount)}/ora${
          durationMinutes > 0
            ? ` · ${durationMinutes} min → ${formatEuro(computedPrice)}`
            : ""
        }`
      : null;

  if (dense) {
    return (
      <div className="space-y-2">
        <div className="flex min-w-0 flex-wrap items-end gap-2">
          {proviEnabled ? (
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-2 text-sm">
              <input
                type="checkbox"
                checked={proviDaSolo}
                onChange={(e) => onProviDaSoloChange(e.target.checked)}
                className="rounded border-neutral-300"
              />
              <span className="min-w-0">
                <span className="font-medium text-neutral-900">Provo da solo</span>
                {proviHint ? (
                  <span className="ml-1 text-xs text-neutral-600">{proviHint}</span>
                ) : null}
              </span>
            </label>
          ) : null}
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <label
              htmlFor={`${idPrefix}-total`}
              className="sr-only"
            >
              Importo totale (€)
            </label>
            <span className="text-xs font-medium text-neutral-600">Totale €</span>
            <input
              id={`${idPrefix}-total`}
              type="number"
              min={0}
              step={0.01}
              inputMode="decimal"
              value={totalPriceEur}
              onChange={(e) => onTotalPriceEurChange(e.target.value)}
              className="w-[5.5rem] min-w-0 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={onApplyComputedPrice}
              className="text-xs font-medium text-[var(--brand)] underline"
            >
              Tariffa {formatEuro(computedPrice)}
            </button>
          </div>
        </div>
        {!proviEnabled ? (
          <p className="text-xs text-neutral-500">
            Questa sala non abilita «Provo da solo».
          </p>
        ) : null}
        {proviDaSolo && slotWarning ? (
          <p className="text-xs text-red-700">{slotWarning}</p>
        ) : null}
      </div>
    );
  }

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
      {proviDaSolo && slotWarning ? (
        <p className="text-xs text-red-700">{slotWarning}</p>
      ) : null}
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