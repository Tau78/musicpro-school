"use client";

import { formatEuro } from "@musicpro/database";

import type { LastMinuteQuickPick } from "@/lib/booking/load-last-minute-quick-picks";

type LastMinuteQuickPicksProps = {
  offers: LastMinuteQuickPick[];
  loading: boolean;
  onSelect: (pick: LastMinuteQuickPick) => void;
};

export function LastMinuteQuickPicks({
  offers,
  loading,
  onSelect,
}: LastMinuteQuickPicksProps) {
  if (loading) {
    return (
      <section
        className="mb-3 rounded-xl border border-rose-200/80 bg-rose-50/60 px-3 py-2.5"
        aria-busy="true"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-rose-900">
          Last minute
        </p>
        <p className="mt-1 text-xs text-rose-800/80">Caricamento offerte…</p>
      </section>
    );
  }

  if (offers.length === 0) {
    return null;
  }

  return (
    <section className="mb-3 min-w-0 max-w-full rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-rose-900">
        Last minute
      </p>
      <p className="mt-0.5 text-[11px] leading-snug text-rose-800/90 sm:text-xs">
        Tocca un&apos;offerta: sala, orario e prezzo promo già impostati.
      </p>
      <ul className="-mx-0.5 mt-2 flex max-w-full gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {offers.map((pick) => {
          const price =
            pick.finalPriceEur ?? pick.basePriceEur ?? null;
          const key = `${pick.roomId}-${pick.startAt}`;

          return (
            <li key={key} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect(pick)}
                className="rounded-full border border-rose-300/80 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-rose-950 shadow-sm transition hover:border-rose-400 hover:bg-rose-50"
              >
                <span className="block whitespace-nowrap">
                  <span className="font-semibold">{pick.roomName}</span>
                  {" · "}
                  {pick.label}
                </span>
                {price != null ? (
                  <span className="mt-0.5 block whitespace-nowrap text-[11px] text-rose-800">
                    {pick.basePriceEur != null &&
                    pick.finalPriceEur != null &&
                    pick.finalPriceEur < pick.basePriceEur ? (
                      <>
                        <span className="text-rose-600/70 line-through">
                          {formatEuro(pick.basePriceEur)}
                        </span>
                        {" "}
                        <span className="font-semibold text-rose-900">
                          {formatEuro(pick.finalPriceEur)}
                        </span>
                      </>
                    ) : (
                      formatEuro(price)
                    )}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}