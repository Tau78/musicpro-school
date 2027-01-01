import { redirect } from "next/navigation";

import {
  currentFiscalYear,
  evaluateTutorAccessGate,
  associatoOnboardingRedirectPath,
  getCurrentMemberWithRoles,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";

export default async function OnboardingHubPage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding");
  }

  const gate = await evaluateTutorAccessGate(
    supabase,
    member.id,
    currentFiscalYear(),
  );
  const path = associatoOnboardingRedirectPath(gate);
  if (path) {
    redirect(path);
  }

  if (gate.onboardingComplete) {
    redirect("/dashboard");
  }

  redirect("/dashboard");
}