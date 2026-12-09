import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentMemberWithRoles } from "@musicpro/database";
import { APP_NAME } from "@musicpro/shared";

import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { OnboardingProfileSection } from "@/components/onboarding/onboarding-profile-section";
import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

export default async function OnboardingFormPage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding/form");
  }

  const status = await getMembershipStatus(supabase, member.id);
  if (status.onboardingComplete) {
    redirect("/dashboard");
  }

  if (status.formCompleted && status.quotaPaid) {
    redirect("/dashboard");
  }

  if (status.formCompleted && !status.canSkipOwnQuota) {
    redirect("/onboarding/quota");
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

      <div className="mx-auto max-w-3xl min-w-0 px-6 py-8 space-y-6">
        {status.hasTutorWards ? (
          <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
            Come <strong>tutore</strong> bastano contatti e consenso privacy per
            accedere ai tutorati; il codice fiscale è richiesto solo se ti
            iscrivi anche come associato (sale, band).
            {status.canSkipOwnQuota ? (
              <>
                {" "}
                <Link href="/dashboard" className="font-medium underline">
                  Salta e vai alla dashboard
                </Link>
                .
              </>
            ) : null}
          </p>
        ) : null}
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
              href="/onboarding/quota"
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
