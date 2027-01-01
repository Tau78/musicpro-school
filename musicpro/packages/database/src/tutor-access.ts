import type { SupabaseClient } from "@supabase/supabase-js";

import { listTutorWards, type TutorWardSummary } from "./members";
import { currentFiscalYear } from "./quotas";
import type { Database } from "./types/database";

type TutorAccessClient = SupabaseClient<Database>;

export type TutorAccessGateEvaluation = {
  hasTutorWards: boolean;
  tutorFormOk: boolean;
  associatoFormOk: boolean;
  quotaOk: boolean;
  canSkipOwnQuota: boolean;
  onboardingComplete: boolean;
};

function trimText(value: string | null | undefined): string {
  return String(value ?? "").trim();
}

function evaluateAssociatoFormOk(member: {
  is_enrollment_draft: boolean;
  tax_code: string | null;
  gdpr_consent: boolean;
  enrolled_at: string | null;
}): boolean {
  return (
    !member.is_enrollment_draft &&
    Boolean(trimText(member.tax_code)) &&
    Boolean(member.gdpr_consent || member.enrolled_at)
  );
}

function evaluateTutorFormOk(member: {
  is_enrollment_draft: boolean;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  gdpr_consent: boolean;
}): boolean {
  const email = trimText(member.email);
  const phone = trimText(member.phone);
  return (
    !member.is_enrollment_draft &&
    Boolean(trimText(member.first_name)) &&
    Boolean(trimText(member.last_name)) &&
    Boolean(email || phone) &&
    Boolean(member.gdpr_consent)
  );
}

/** True se il membro ha almeno un tutorato in `tutor_links`. */
export async function hasTutorWards(
  client: TutorAccessClient,
  memberId: string,
): Promise<boolean> {
  const untyped = client as unknown as SupabaseClient;
  const { count, error } = await untyped
    .from("tutor_links")
    .select("id", { count: "exact", head: true })
    .eq("tutor_member_id", memberId);

  if (error) {
    throw new Error(error.message || "Impossibile verificare i tutorati.");
  }

  return (count ?? 0) > 0;
}

/**
 * Valuta form associato/tutore e quota annuale (parità con middleware web e gate mobile).
 */
export async function evaluateTutorAccessGate(
  client: TutorAccessClient,
  memberId: string,
  fiscalYear: number,
): Promise<TutorAccessGateEvaluation> {
  const [{ data: member }, { data: quotaRpc }, tutorWards] = await Promise.all([
    client
      .from("members")
      .select(
        "is_enrollment_draft, tax_code, gdpr_consent, enrolled_at, first_name, last_name, email, phone",
      )
      .eq("id", memberId)
      .maybeSingle(),
    client.rpc("member_quota_ok", {
      p_member_id: memberId,
      p_fiscal_year: fiscalYear,
    }),
    hasTutorWards(client, memberId),
  ]);

  const quotaOk = Boolean(quotaRpc);

  if (!member) {
    return {
      hasTutorWards: tutorWards,
      tutorFormOk: false,
      associatoFormOk: false,
      quotaOk,
      canSkipOwnQuota: false,
      onboardingComplete: false,
    };
  }

  const associatoFormOk = evaluateAssociatoFormOk(member);
  const tutorFormOk = evaluateTutorFormOk(member);
  const canSkipOwnQuota = tutorWards && tutorFormOk && !quotaOk;
  const onboardingComplete =
    (associatoFormOk && quotaOk) || (tutorWards && tutorFormOk);

  return {
    hasTutorWards: tutorWards,
    tutorFormOk,
    associatoFormOk,
    quotaOk,
    canSkipOwnQuota,
    onboardingComplete,
  };
}

export type AssociatoOnboardingRedirect =
  | "/onboarding/tutore"
  | "/onboarding"
  | "/onboarding/form"
  | "/onboarding/quota";

/**
 * Redirect obbligatorio verso onboarding (anagrafica/tutore/quota).
 * L'anno fiscale segue `currentFiscalYear()` (Europe/Rome), quindi dal 1/1 si riattiva da solo.
 */
export function associatoOnboardingRedirectPath(
  gate: TutorAccessGateEvaluation,
): AssociatoOnboardingRedirect | null {
  if (gate.hasTutorWards && !gate.tutorFormOk) {
    return "/onboarding/tutore";
  }
  if (!gate.hasTutorWards && !gate.associatoFormOk) {
    return "/onboarding/form";
  }
  if (
    gate.associatoFormOk &&
    !gate.quotaOk &&
    !gate.canSkipOwnQuota
  ) {
    return "/onboarding/quota";
  }
  return null;
}

/** Banner rinnovo quota in dashboard (associato con anagrafica ok, quota anno corrente non versata). */
export function associatoNeedsQuotaRenewalBanner(
  gate: TutorAccessGateEvaluation,
): boolean {
  if (gate.canSkipOwnQuota || gate.quotaOk) {
    return false;
  }
  return gate.associatoFormOk;
}

/** Tutorati con quota associativa dell'anno fiscale non ancora versata. */
export async function listTutorWardsUnpaidQuota(
  client: TutorAccessClient,
  tutorMemberId: string,
  fiscalYear: number = currentFiscalYear(),
): Promise<TutorWardSummary[]> {
  const wards = await listTutorWards(client, tutorMemberId);
  if (wards.length === 0) return [];

  const unpaid: TutorWardSummary[] = [];
  for (const ward of wards) {
    const { data: ok, error } = await client.rpc("member_quota_ok", {
      p_member_id: ward.id,
      p_fiscal_year: fiscalYear,
    });
    if (error) {
      throw new Error(
        error.message || "Impossibile verificare le quote dei tutorati.",
      );
    }
    if (!ok) {
      unpaid.push(ward);
    }
  }
  return unpaid;
}