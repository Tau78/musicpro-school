import type { SupabaseClient } from "@supabase/supabase-js";

import {
  associatoNeedsQuotaRenewalBanner,
  associatoOnboardingRedirectPath,
  currentFiscalYear,
  evaluateTutorAccessGate,
  listTutorWardsUnpaidQuota,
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

export type QuotaAttentionKind = "own" | "wards" | "both";

export type OnboardingGateResult = {
  required: boolean;
  /** Path web da aprire nel sheet (null se ok). */
  webPath: string | null;
  /** Quota anno corrente (o tutorati) da versare — banner nativo, non blocca i tab. */
  needsQuotaAttention: boolean;
  quotaAttentionWebPath: string | null;
  quotaAttentionKind: QuotaAttentionKind | null;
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
    return {
      required: false,
      webPath: null,
      needsQuotaAttention: false,
      quotaAttentionWebPath: null,
      quotaAttentionKind: null,
    };
  }

  const gate = await evaluateTutorAccessGate(
    supabase,
    memberId,
    currentFiscalYear(),
  );

  const redirectPath = associatoOnboardingRedirectPath(gate);
  const ownQuota = associatoNeedsQuotaRenewalBanner(gate);
  const unpaidWards = gate.hasTutorWards
    ? await listTutorWardsUnpaidQuota(supabase, memberId)
    : [];
  const needsQuotaAttention = ownQuota || unpaidWards.length > 0;
  let quotaAttentionKind: QuotaAttentionKind | null = null;
  if (ownQuota && unpaidWards.length > 0) {
    quotaAttentionKind = "both";
  } else if (unpaidWards.length > 0) {
    quotaAttentionKind = "wards";
  } else if (ownQuota) {
    quotaAttentionKind = "own";
  }
  const quotaAttentionWebPath = needsQuotaAttention
    ? unpaidWards.length > 0
      ? "/dashboard/rette"
      : "/onboarding/quota"
    : null;

  if (redirectPath) {
    return {
      required: true,
      webPath: redirectPath,
      needsQuotaAttention,
      quotaAttentionWebPath,
      quotaAttentionKind,
    };
  }

  return {
    required: false,
    webPath: null,
    needsQuotaAttention,
    quotaAttentionWebPath,
    quotaAttentionKind,
  };
}