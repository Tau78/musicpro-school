import type { SupabaseClient } from "@supabase/supabase-js";

import {
  associatoOnboardingRedirectPath,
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

  const redirectPath = associatoOnboardingRedirectPath(gate);
  if (redirectPath) {
    return { required: true, webPath: redirectPath };
  }

  return { required: false, webPath: null };
}