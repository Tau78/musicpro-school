import Link from "next/link";
import { redirect } from "next/navigation";

import {
  formatQuotaEuro,
  getCurrentMemberWithRoles,
} from "@musicpro/database";
import { APP_NAME } from "@musicpro/shared";

import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { QuotaPayButton } from "@/components/onboarding/quota-pay-button";
import {
  AssociatoUpgradeNotice,
  TutorDashboardCta,
} from "@/components/onboarding/tutor-onboarding-ctas";
import {
  appendOnboardingReturnHref,
  safeRelativeRedirectPath,
} from "@/lib/associato-onboarding-redirect";
import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

const QUOTA_RETURN_PATHS = new Set([
  "/onboarding/quota",
  "/prenotazioni",
  "/prenotazioni/mie",
  "/dashboard",
  "/dashboard/rette",
]);

function quotaReturnPath(raw: string | undefined): string | undefined {
  const safe = safeRelativeRedirectPath(raw);
  if (!safe || !QUOTA_RETURN_PATHS.has(safe.split("?")[0] ?? safe)) {
    return undefined;
  }
  return safe.split("?")[0];
}

interface QuotaPageProps {
  searchParams: Promise<{ dopoPagamento?: string; redirect?: string }>;
}

export default async function OnboardingQuotaPage({ searchParams }: QuotaPageProps) {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding/quota");
  }

  const status = await getMembershipStatus(supabase, member.id);
  const params = await searchParams;
  const paymentComplete = params.dopoPagamento === "1";
  const returnAfterQuota = quotaReturnPath(params.redirect);

  if (status.onboardingComplete || status.quotaPaid) {
    redirect(returnAfterQuota ?? "/dashboard");
  }

  if (status.hasTutorWards && status.canSkipOwnQuota && !status.formCompleted) {
    redirect("/onboarding/tutore");
  }

  const amountLabel =
    status.quotaAmountEur != null
      ? formatQuotaEuro(status.quotaAmountEur)
      : "—";

  const tutorQuotaView = status.canSkipOwnQuota;
  const formHref = appendOnboardingReturnHref(
    "/onboarding/form",
    params.redirect,
  );

  return (
    <main className="min-h-screen">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-sm font-medium text-[var(--brand-accent)]">
              {APP_NAME}
            </p>
            <h1 className="text-xl font-semibold text-[var(--brand)]">
              Quota associativa {status.fiscalYear}
            </h1>
          </div>
          <AssociateHeaderNav />
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-6 py-8">
        {!status.canPayQuota ? (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Prima di pagare la quota,{" "}
            <Link href={formHref} className="font-medium underline">
              completa il modulo iscrizione
            </Link>{" "}
            (anagrafica mancante sul profilo).
          </div>
        ) : !status.formCompleted ? (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Puoi pagare con i dati già sul profilo. Il{" "}
            <Link href={formHref} className="font-medium underline">
              modulo iscrizione formale
            </Link>{" "}
            resta da completare per chiudere l&apos;onboarding.
          </div>
        ) : null}

        {paymentComplete ? (
          <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">
            Pagamento ricevuto. Se la dashboard non si aggiorna subito, ricarica
            tra qualche secondo: ruolo e quota si allineano alla conferma del
            pagamento.
          </div>
        ) : null}

        {tutorQuotaView ? (
          <div className="mb-6 space-y-4 rounded-xl border border-neutral-200 bg-white p-6">
            <TutorDashboardCta />
            <AssociatoUpgradeNotice />
          </div>
        ) : null}

        <section
          className={
            tutorQuotaView
              ? "rounded-xl border border-dashed border-neutral-300 bg-neutral-50/80 p-6"
              : "rounded-xl border border-neutral-200 bg-white p-6"
          }
        >
          <h2 className="text-lg font-medium text-[var(--brand)]">
            Versa la quota associativa
          </h2>
          <p className="mt-2 text-sm text-neutral-600">
            La quota annuale è obbligatoria per prenotare le sale prova e
            partecipare alle band.
          </p>

          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between gap-4 border-b border-neutral-100 pb-3">
              <dt className="text-neutral-500">Anno</dt>
              <dd className="font-medium">{status.fiscalYear}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-neutral-500">Importo</dt>
              <dd className="text-2xl font-semibold text-[var(--brand)]">
                {amountLabel}
              </dd>
            </div>
          </dl>

          <div className="mt-6">
            <QuotaPayButton
              disabled={!status.canPayQuota}
              returnPath={returnAfterQuota}
            />
          </div>

          <p className="mt-4 text-xs text-neutral-500">
            Pagamento sicuro con carta. Riceverai conferma via email.
          </p>
        </section>
      </div>
    </main>
  );
}