"use client";

import { formatEuro, todayInRome } from "@musicpro/database";

import { lastMinuteChipScheduleLine } from "@/lib/booking/last-minute-chip-label";
import {
  lastMinuteQuickPickKey,
  type LastMinuteQuickPick,
} from "@/lib/booking/load-last-minute-quick-picks";

type LastMinuteQuickPicksProps = {
  offers: LastMinuteQuickPick[];
  selectedPickKey: string | null;
  promoPriceEligible: boolean;
  overflowTonight?: number;
  overflowUpcoming?: number;
  loading: boolean;
  error: string | null;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onRetry: () => void;
  onSelect: (pick: LastMinuteQuickPick) => void;
};

function splitOffersByUrgency(
  offers: LastMinuteQuickPick[],
  todayRome: string,
) {
  const tonight: LastMinuteQuickPick[] = [];
  const upcoming: LastMinuteQuickPick[] = [];

  for (const pick of offers) {
    const day = pick.date;
    if (day === todayRome) {
      tonight.push(pick);
    } else {
      upcoming.push(pick);
    }
  }

  return { tonight, upcoming };
}

function OfferChip({
  pick,
  selected,
  emphasize,
  promoPriceEligible,
  todayRome,
  onSelect,
}: {
  pick: LastMinuteQuickPick;
  selected: boolean;
  emphasize: boolean;
  promoPriceEligible: boolean;
  todayRome: string;
  onSelect: (pick: LastMinuteQuickPick) => void;
}) {
  const scheduleLine = lastMinuteChipScheduleLine(pick, todayRome);
  const hasPromo =
    promoPriceEligible &&
    pick.finalPriceEur != null &&
    pick.basePriceEur != null &&
    pick.finalPriceEur < pick.basePriceEur;

  const baseShape =
    "min-w-0 rounded-xl px-2.5 py-2 text-left text-xs shadow-sm transition sm:px-3";

  return (
    <li className="min-w-0 max-w-full">
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(pick)}
        className={
          selected
            ? `${baseShape} w-full max-w-full border-2 border-[var(--brand)] bg-[var(--brand)] font-semibold text-white`
            : emphasize
              ? `${baseShape} w-full max-w-full border-2 border-[var(--brand)] bg-white font-semibold text-rose-950 hover:bg-rose-50`
              : `${baseShape} w-full max-w-full border border-rose-300/80 bg-white font-medium text-rose-950 hover:border-rose-400 hover:bg-rose-50`
        }
      >
        <span className="block min-w-0 text-left leading-snug">
          <span className="font-semibold">{pick.roomName}</span>
          {" · "}
          {scheduleLine}
          {hasPromo && pick.discountPercent != null ? (
            <span
              className={
                selected
                  ? "lm-discount-badge lm-discount-badge--selected"
                  : "lm-discount-badge"
              }
            >
              −{pick.discountPercent}%
            </span>
          ) : null}
        </span>
        {pick.basePriceEur != null ? (
          <span
            className={
              selected
                ? "mt-0.5 block text-[11px] text-white/90"
                : "mt-0.5 block text-[11px] text-rose-800"
            }
          >
            {hasPromo ? (
              <>
                <span className={selected ? "text-white/60 line-through" : "text-rose-600/70 line-through"}>
                  {formatEuro(pick.basePriceEur)}
                </span>{" "}
                <span className={selected ? "font-semibold text-white" : "font-semibold text-rose-900"}>
                  {formatEuro(pick.finalPriceEur!)}
                </span>
              </>
            ) : (
              formatEuro(pick.basePriceEur)
            )}
          </span>
        ) : null}
      </button>
    </li>
  );
}

function ChipRow({
  title,
  items,
  selectedPickKey,
  emphasize,
  promoPriceEligible,
  emptyMessage,
  todayRome,
  onSelect,
}: {
  title: string;
  items: LastMinuteQuickPick[];
  selectedPickKey: string | null;
  emphasize: boolean;
  promoPriceEligible: boolean;
  emptyMessage?: string;
  todayRome: string;
  onSelect: (pick: LastMinuteQuickPick) => void;
}) {
  if (items.length === 0 && !emptyMessage) return null;

  return (
    <div className={emphasize ? "mt-2" : "mt-2.5"}>
      <p
        className={
          emphasize
            ? "text-[11px] font-bold uppercase tracking-wide text-[var(--brand)]"
            : "text-[11px] font-semibold uppercase tracking-wide text-rose-800/90"
        }
      >
        {title}
      </p>
      {items.length === 0 ? (
        <p className="mt-1 text-[11px] leading-snug text-rose-800/75 sm:text-xs">
          {emptyMessage}
        </p>
      ) : (
        <ul className="mt-1.5 grid min-w-0 max-w-full grid-cols-1 gap-1.5 sm:grid-cols-2">
          {items.map((pick) => (
            <OfferChip
              key={`${pick.roomId}-${pick.startAt}`}
              pick={pick}
              selected={selectedPickKey === lastMinuteQuickPickKey(pick)}
              emphasize={emphasize}
              promoPriceEligible={promoPriceEligible}
              todayRome={todayRome}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function LastMinuteHeader({
  collapsed,
  summary,
  onToggleCollapsed,
}: {
  collapsed: boolean;
  summary?: string;
  onToggleCollapsed?: () => void;
}) {
  const title = (
    <span className="text-xs font-semibold uppercase tracking-wide text-rose-900">
      Last minute
    </span>
  );

  if (!onToggleCollapsed) {
    return title;
  }

  return (
    <button
      type="button"
      onClick={onToggleCollapsed}
      aria-expanded={!collapsed}
      className="flex w-full min-w-0 items-center justify-between gap-2 text-left"
    >
      <span className="min-w-0">
        {title}
        {collapsed && summary ? (
          <span className="mt-0.5 block truncate text-[11px] font-medium normal-case tracking-normal text-rose-800/90">
            {summary}
          </span>
        ) : null}
      </span>
      <span
        className="shrink-0 text-[11px] font-semibold text-rose-800"
        aria-hidden="true"
      >
        {collapsed ? "Apri" : "Chiudi"}
      </span>
    </button>
  );
}

export function LastMinuteQuickPicks({
  offers,
  selectedPickKey,
  promoPriceEligible,
  overflowTonight = 0,
  overflowUpcoming = 0,
  loading,
  error,
  collapsed = false,
  onToggleCollapsed,
  onRetry,
  onSelect,
}: LastMinuteQuickPicksProps) {
  const showLoadingShell = loading && offers.length === 0;
  const offerCount = offers.length + overflowTonight + overflowUpcoming;
  const collapsedSummary =
    offerCount > 0
      ? `${offerCount} offert${offerCount === 1 ? "a" : "e"} · tocca per aprire`
      : undefined;

  if (showLoadingShell) {
    return (
      <section
        className="mb-3 rounded-xl border border-rose-200/80 bg-rose-50/60 px-3 py-2.5"
        aria-busy="true"
      >
        <LastMinuteHeader
          collapsed={collapsed}
          onToggleCollapsed={onToggleCollapsed}
        />
        {!collapsed ? (
          <p className="mt-1 text-xs text-rose-800/80">Caricamento offerte…</p>
        ) : null}
      </section>
    );
  }

  if (error) {
    return (
      <section className="mb-3 min-w-0 max-w-full rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2.5">
        <LastMinuteHeader
          collapsed={collapsed}
          summary="Tocca per riprovare"
          onToggleCollapsed={onToggleCollapsed}
        />
        {!collapsed ? (
          <>
            <p className="mt-1 text-xs text-rose-800">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 text-xs font-medium text-[var(--brand)] underline"
            >
              Riprova
            </button>
          </>
        ) : null}
      </section>
    );
  }

  if (offers.length === 0) {
    return (
      <section className="mb-3 min-w-0 max-w-full rounded-xl border border-rose-100 bg-rose-50/40 px-3 py-2">
        <LastMinuteHeader
          collapsed={collapsed}
          summary="Nessuna offerta"
          onToggleCollapsed={onToggleCollapsed}
        />
        {!collapsed ? (
          <p className="mt-0.5 text-[11px] leading-snug text-rose-800/80 sm:text-xs">
            Nessuna offerta al momento. Controlla più tardi o prenota con i pulsanti
            sotto.
          </p>
        ) : null}
      </section>
    );
  }

  const todayRome = todayInRome();
  const { tonight, upcoming } = splitOffersByUrgency(offers, todayRome);

  return (
    <section
      className="mb-3 min-w-0 max-w-full rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2.5"
      aria-busy={loading || undefined}
    >
      <LastMinuteHeader
        collapsed={collapsed}
        summary={collapsedSummary}
        onToggleCollapsed={onToggleCollapsed}
      />
      {!collapsed ? (
        <>
          <p className="mt-0.5 text-[11px] leading-snug text-rose-800/90 sm:text-xs">
            {selectedPickKey
              ? "Tocca di nuovo l’offerta selezionata per scegliere libero sotto."
              : "Tocca un’offerta: sala e orario già impostati."}
          </p>
          {!promoPriceEligible ? (
            <p className="mt-1 text-[11px] leading-snug text-rose-800/85">
              Lo sconto non è attivo per te in questo periodo: puoi comunque prenotare
              questi orari al prezzo di listino.
            </p>
          ) : null}
          {tonight.length > 0 ? (
            <ChipRow
              title="Stasera"
              items={tonight}
              selectedPickKey={selectedPickKey}
              emphasize
              promoPriceEligible={promoPriceEligible}
              todayRome={todayRome}
              onSelect={onSelect}
            />
          ) : null}
          <ChipRow
            title="Prossimi giorni"
            items={upcoming}
            selectedPickKey={selectedPickKey}
            emphasize={false}
            promoPriceEligible={promoPriceEligible}
            todayRome={todayRome}
            onSelect={onSelect}
          />
          {overflowTonight + overflowUpcoming > 0 ? (
            <p className="mt-2 text-[11px] text-rose-800/85">
              Altre {overflowTonight + overflowUpcoming} offerte: scegli sala e orario
              nei passaggi sotto.
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}