import { redirect } from "next/navigation";

import { getCurrentMemberWithRoles } from "@musicpro/database";
import { APP_NAME } from "@musicpro/shared";

import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { OnboardingProfileSection } from "@/components/onboarding/onboarding-profile-section";
import {
  AssociatoUpgradeNotice,
  TutorDashboardCta,
} from "@/components/onboarding/tutor-onboarding-ctas";
import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

export default async function OnboardingTutorePage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding/tutore");
  }

  const status = await getMembershipStatus(supabase, member.id);

  if (!status.hasTutorWards) {
    redirect("/onboarding");
  }

  if (status.onboardingComplete) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-sm font-medium text-[var(--brand-accent)]">
              {APP_NAME}
            </p>
            <h1 className="text-xl font-semibold text-[var(--brand)]">
              Accesso tutore
            </h1>
          </div>
          <AssociateHeaderNav />
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
        <OnboardingProfileSection
          supabase={supabase}
          memberId={member.id}
          firstName={member.firstName}
          lastName={member.lastName}
          tutorAccessMode
        />

        {status.tutorFormOk ? (
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <TutorDashboardCta />
          </div>
        ) : null}

        <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
          <AssociatoUpgradeNotice />
        </div>
      </div>
    </main>
  );
}