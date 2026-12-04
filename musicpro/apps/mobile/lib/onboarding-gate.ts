import type { SupabaseClient } from "@supabase/supabase-js";

import {
  currentFiscalYear,
  listTutorWards,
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

  const fiscalYear = currentFiscalYear();

  const [{ data: member }, { data: quotaOk }] = await Promise.all([
    supabase
      .from("members")
      .select("tax_code, gdpr_consent, enrolled_at, is_enrollment_draft")
      .eq("id", memberId)
      .maybeSingle(),
    supabase.rpc("member_quota_ok", {
      p_member_id: memberId,
      p_fiscal_year: fiscalYear,
    }),
  ]);

  const taxCode = String(member?.tax_code ?? "").trim();
  const formOk = Boolean(
    member &&
      !member.is_enrollment_draft &&
      taxCode &&
      (member.gdpr_consent || member.enrolled_at),
  );

  let hasTutorWards = false;
  if (!quotaOk && formOk) {
    const wards = await listTutorWards(supabase, memberId).catch(() => []);
    hasTutorWards = wards.length > 0;
  }

  if (formOk && (quotaOk || hasTutorWards)) {
    return { required: false, webPath: null };
  }

  if (!formOk) {
    return { required: true, webPath: "/onboarding/form" };
  }

  if (!quotaOk && !hasTutorWards) {
    return { required: true, webPath: "/onboarding/quota" };
  }

  return { required: true, webPath: "/onboarding" };
}