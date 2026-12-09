import type { SupabaseClient } from "@supabase/supabase-js";

import {
  currentFiscalYear,
  evaluateTutorAccessGate,
  type Database,
} from "@musicpro/database";
import { MemberRole, type MemberRoleValue } from "@musicpro/shared";

function shouldSkipOnboardingCheck(roles: MemberRoleValue[]): boolean {
  return (
    roles.includes(MemberRole.Admin) ||
    roles.includes(MemberRole.Docente) ||
    roles.includes(MemberRole.Segreteria) ||
    roles.includes(MemberRole.Collaboratore)
  );
}

export type OnboardingGateResult = {
  required: boolean;
  /** Path web da aprire nel sheet (null se ok). */
  webPath: string | null;
};

/**
 * Parità con `lib/supabase/middleware.ts` per associati puri.
 */
export async function evaluateOnboardingGate(
  supabase: SupabaseClient<Database>,
  memberId: string,
  roles: MemberRoleValue[],
): Promise<OnboardingGateResult> {
  if (!roles.includes(MemberRole.Associato) || shouldSkipOnboardingCheck(roles)) {
    return { required: false, webPath: null };
  }

  const gate = await evaluateTutorAccessGate(
    supabase,
    memberId,
    currentFiscalYear(),
  );

  if (gate.onboardingComplete) {
    return { required: false, webPath: null };
  }

  if (gate.hasTutorWards && !gate.tutorFormOk) {
    return { required: true, webPath: "/onboarding/form" };
  }

  if (!gate.associatoFormOk && !gate.tutorFormOk) {
    return { required: true, webPath: "/onboarding/form" };
  }

  if (!gate.quotaOk && !gate.canSkipOwnQuota) {
    return { required: true, webPath: "/onboarding/quota" };
  }

  return { required: true, webPath: "/onboarding" };
}