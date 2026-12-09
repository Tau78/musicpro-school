import Link from "next/link";

import {
  formatQuotaEuro,
  type AnnualQuotaSetting,
  type MemberAnnualQuota,
} from "@musicpro/database";

import { MemberQuotaSummary } from "@/components/admin/member-quota-summary";
import { QuotaPayButton } from "@/components/onboarding/quota-pay-button";
import {
  AssociatoUpgradeNotice,
  TutorDashboardCta,
} from "@/components/onboarding/tutor-onboarding-ctas";
import type { MembershipStatus } from "@/lib/membership";

type MemberQuotaPanelProps = Pick<
  MembershipStatus,
  | "fiscalYear"
  | "formCompleted"
  | "canPayQuota"
  | "quotaPaid"
  | "quotaAmountEur"
  | "canSkipOwnQuota"
> & {
  quotas: MemberAnnualQuota[];
  quotaSettings: AnnualQuotaSetting[];
  enrolledAt?: string | null;
  embedded?: boolean;
};

export function MemberQuotaPanel({
  fiscalYear,
  formCompleted,
  canPayQuota,
  quotaPaid,
  quotaAmountEur,
  canSkipOwnQuota = false,
  quotas,
  quotaSettings,
  enrolledAt,
  embedded = false,
}: MemberQuotaPanelProps) {
  const amountLabel =
    quotaAmountEur != null ? formatQuotaEuro(quotaAmountEur) : "—";

  const body = (
    <>
      {!embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[var(--brand)]">
              Quota associativa
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Storico versamenti e pagamento dell&apos;anno in corso.
            </p>
          </div>
          {quotaPaid ? (
            <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">
              {fiscalYear} in regola
            </span>
          ) : (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">
              {fiscalYear} da versare
            </span>
          )}
        </div>
      ) : null}

      <div className={embedded ? "" : "mt-4"}>
        <MemberQuotaSummary
          quotas={quotas}
          quotaSettings={quotaSettings}
          enrolledAt={enrolledAt}
          associateView={embedded}
        />
      </div>

      {!quotaPaid && canSkipOwnQuota ? (
        <div className="mt-4 space-y-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
          <TutorDashboardCta />
          <AssociatoUpgradeNotice />
        </div>
      ) : null}

      {!quotaPaid && canSkipOwnQuota ? (
        <div className="mt-4 rounded-lg border border-dashed border-neutral-300 bg-white px-4 py-3">
          {!canPayQuota ? (
            <p className="text-sm text-neutral-700">
              <Link href="/onboarding/form" className="font-medium underline">
                Completa l&apos;anagrafica
              </Link>{" "}
              per versare la quota associativa.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-sm text-neutral-700">
                Quota {fiscalYear}:{" "}
                <span className="font-semibold">{amountLabel}</span>
              </p>
              <QuotaPayButton />
            </div>
          )}
        </div>
      ) : null}

      {!quotaPaid && !canSkipOwnQuota ? (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
          {!canPayQuota ? (
            <p className="text-sm text-amber-900">
              Prima di pagare,{" "}
              <Link href="/onboarding/form" className="font-medium underline">
                completa il modulo iscrizione
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-sm text-amber-900">
                Importo {fiscalYear}:{" "}
                <span className="font-semibold">{amountLabel}</span>
                {!formCompleted ? (
                  <span className="mt-1 block text-xs font-normal">
                    Modulo formale ancora da completare —{" "}
                    <Link href="/onboarding/form" className="underline">
                      apri modulo
                    </Link>
                    .
                  </span>
                ) : null}
              </p>
              <QuotaPayButton />
            </div>
          )}
        </div>
      ) : null}
    </>
  );

  if (embedded) {
    return <div className="min-w-0 max-w-full space-y-3">{body}</div>;
  }

  return <section className="glass-card p-6">{body}</section>;
}
