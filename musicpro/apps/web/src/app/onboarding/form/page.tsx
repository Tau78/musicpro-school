import Link from "next/link";
import { redirect } from "next/navigation";

import {
  associatoOnboardingRedirectPath,
  currentFiscalYear,
  evaluateTutorAccessGate,
  getCurrentMemberWithRoles,
} from "@musicpro/database";
import { APP_NAME } from "@musicpro/shared";

import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { OnboardingProfileSection } from "@/components/onboarding/onboarding-profile-section";
import {
  appendOnboardingReturnHref,
  safeRelativeRedirectPath,
} from "@/lib/associato-onboarding-redirect";
import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

interface FormPageProps {
  searchParams: Promise<{ redirect?: string }>;
}

export default async function OnboardingFormPage({ searchParams }: FormPageProps) {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding/form");
  }

  const params = await searchParams;
  const returnAfter = params.redirect;
  const quotaHref = appendOnboardingReturnHref("/onboarding/quota", returnAfter);
  const dashboardHref =
    safeRelativeRedirectPath(returnAfter) ?? "/dashboard";

  const [gate, status] = await Promise.all([
    evaluateTutorAccessGate(supabase, member.id, currentFiscalYear()),
    getMembershipStatus(supabase, member.id),
  ]);

  const gatePath = associatoOnboardingRedirectPath(gate);
  if (gatePath === "/onboarding/quota") {
    redirect(quotaHref);
  }
  if (gatePath && gatePath !== "/onboarding/form") {
    redirect(gatePath);
  }

  if (gate.onboardingComplete) {
    redirect(dashboardHref);
  }

  if (status.quotaPaid && !status.formCompleted) {
    return (
      <main className="min-h-screen">
        <header className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex min-w-0 max-w-3xl items-center justify-between px-6 py-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--brand-accent)]">
                {APP_NAME}
              </p>
              <h1 className="truncate text-xl font-semibold text-[var(--brand)]">
                Anagrafica
              </h1>
            </div>
            <AssociateHeaderNav />
          </div>
        </header>

        <div className="mx-auto max-w-3xl min-w-0 px-6 py-8">
          {status.quotaPaid ? (
            <p className="mb-4 text-sm text-amber-900">
              Quota associativa {status.fiscalYear} già versata: completa
              l&apos;anagrafica per sbloccare dashboard e prenotazioni.
            </p>
          ) : null}
          <OnboardingProfileSection
            supabase={supabase}
            memberId={member.id}
            firstName={member.firstName}
            lastName={member.lastName}
            showPdfLink
          />
        </div>
      </main>
    );
  }

  const canSkipToQuota = status.canPayQuota;

  return (
    <main className="min-h-screen">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex min-w-0 max-w-3xl items-center justify-between px-6 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[var(--brand-accent)]">
              {APP_NAME}
            </p>
            <h1 className="truncate text-xl font-semibold text-[var(--brand)]">
              Anagrafica
            </h1>
          </div>
          <AssociateHeaderNav />
        </div>
      </header>

      <div className="mx-auto max-w-3xl min-w-0 space-y-6 px-6 py-8">
        <OnboardingProfileSection
          supabase={supabase}
          memberId={member.id}
          firstName={member.firstName}
          lastName={member.lastName}
          showPdfLink
        />

        {canSkipToQuota ? (
          <div className="flex min-w-0 max-w-full flex-wrap gap-3">
            <Link
              href={quotaHref}
              className="inline-flex rounded-lg border border-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-800 hover:bg-neutral-50"
            >
              Vai al pagamento quota
            </Link>
          </div>
        ) : null}
      </div>
    </main>
  );
}