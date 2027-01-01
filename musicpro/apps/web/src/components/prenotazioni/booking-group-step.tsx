"use client";

import Link from "next/link";

import type { MyBandSummary } from "@musicpro/database";

import type { MembershipStatus } from "@/lib/membership";

import { BandSelectStep } from "@/components/prenotazioni/band-select-step";
import {
  BookingCompanionInvite,
  type CompanionDeclaration,
} from "@/components/prenotazioni/booking-companion-invite";

export function BookingGroupStep({
  path,
  onPathChange,
  bands,
  selectedBandId,
  onSelectBand,
  quotaStatus,
  companionDeclaration,
  onCompanionDeclarationChange,
  companionInviteIds,
  onCompanionInviteIds,
  onCompanionQuotaOkCount,
  onResolvedMemberIds,
  onContinue,
  onBack,
}: {
  path: "band" | "associates";
  onPathChange: (path: "band" | "associates") => void;
  bands: MyBandSummary[];
  selectedBandId: string;
  onSelectBand: (id: string) => void;
  quotaStatus: Pick<
    MembershipStatus,
    | "fiscalYear"
    | "formCompleted"
    | "canPayQuota"
    | "quotaPaid"
    | "quotaAmountEur"
  > | null;
  companionDeclaration: CompanionDeclaration;
  onCompanionDeclarationChange: (value: CompanionDeclaration) => void;
  companionInviteIds: string[];
  onCompanionInviteIds: (ids: string[]) => void;
  onCompanionQuotaOkCount: (count: number) => void;
  onResolvedMemberIds: (ids: string[]) => void;
  onContinue: () => void;
  onBack: () => void;
}) {
  const bookable = bands.filter(
    (b) => b.myStatus === "active" && b.allQuotaOk,
  );
  const canContinueBand = path === "band" && selectedBandId.length > 0;

  return (
    <div className="mt-3 min-w-0 max-w-full space-y-3 sm:mt-4">
      {bookable.length > 0 ? (
        <GroupPathTabs path={path} onPathChange={onPathChange} />
      ) : null}

      {path === "band" && bookable.length > 0 ? (
        <BandSelectStep
          bands={bands}
          selectedBandId={selectedBandId}
          onSelectBand={onSelectBand}
          onContinue={onContinue}
          onBack={onBack}
          quotaStatus={quotaStatus}
        />
      ) : (
        <section className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="min-w-0">
            <h2 className="text-base font-medium text-[var(--brand)]">
              Chi viene in sala?
            </h2>
            <p className="mt-1 text-xs text-neutral-600 sm:text-sm">
              Indica almeno un altro associato con quota in regola (tu incluso =
              minimo 2 persone).
            </p>
          </div>
          <BookingCompanionInvite
            hidden={false}
            declaration={companionDeclaration}
            onDeclarationChange={onCompanionDeclarationChange}
            inviteIds={companionInviteIds}
            onInviteIds={onCompanionInviteIds}
            onQuotaOkCount={onCompanionQuotaOkCount}
            onResolvedMemberIds={onResolvedMemberIds}
          />
          <p className="text-xs text-neutral-500">
            In sede possiamo verificare che gli accessi corrispondano — è per
            tutelare le sale.
          </p>
          <div className="flex min-w-0 max-w-full flex-wrap gap-2">
            <button
              type="button"
              onClick={onContinue}
              className="rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
            >
              Continua
            </button>
            {bookable.length > 0 ? (
              <button
                type="button"
                onClick={() => onPathChange("band")}
                className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm"
              >
                Ho già una Band
              </button>
            ) : (
              <Link
                href="/dashboard/band"
                className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm"
              >
                Crea Band
              </Link>
            )}
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm"
            >
              Indietro
            </button>
          </div>
        </section>
      )}

      {path === "band" && canContinueBand ? null : null}
    </div>
  );
}

function GroupPathTabs({
  path,
  onPathChange,
}: {
  path: "band" | "associates";
  onPathChange: (path: "band" | "associates") => void;
}) {
  return (
    <div
      className="flex min-w-0 max-w-full flex-wrap gap-2"
      role="group"
      aria-label="Tipo di gruppo"
    >
      <button
        type="button"
        onClick={() => onPathChange("band")}
        className={`min-w-0 flex-1 rounded-lg px-3 py-2 text-xs font-medium sm:text-sm ${
          path === "band"
            ? "bg-[var(--brand)] text-white"
            : "border border-neutral-200 bg-white text-neutral-800"
        }`}
      >
        La mia Band
      </button>
      <button
        type="button"
        onClick={() => onPathChange("associates")}
        className={`min-w-0 flex-1 rounded-lg px-3 py-2 text-xs font-medium sm:text-sm ${
          path === "associates"
            ? "bg-[var(--brand)] text-white"
            : "border border-neutral-200 bg-white text-neutral-800"
        }`}
      >
        Associati
      </button>
    </div>
  );
}