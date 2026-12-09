import { redirect } from "next/navigation";

import { getCurrentMemberWithRoles } from "@musicpro/database";

import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

export default async function OnboardingHubPage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding");
  }

  const status = await getMembershipStatus(supabase, member.id);

  if (status.onboardingComplete) {
    redirect("/dashboard");
  }

  if (status.hasTutorWards && !status.tutorFormOk) {
    redirect("/onboarding/form");
  }

  if (!status.formCompleted && !status.tutorFormOk) {
    redirect("/onboarding/form");
  }

  if (!status.quotaPaid && !status.canSkipOwnQuota) {
    redirect("/onboarding/quota");
  }

  redirect("/dashboard");
}
