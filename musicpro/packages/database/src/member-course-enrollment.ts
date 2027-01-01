import type { SupabaseClient } from "@supabase/supabase-js";

import { hasTutorWards } from "./tutor-access";
import { currentFiscalYear } from "./quotas";
import type { Database } from "./types/database";

type Client = SupabaseClient<Database>;

export type MemberCourseEnrollmentKind =
  | "associato_ok"
  | "draft"
  | "incomplete"
  | "tutor_with_wards"
  | "tutor_contact_only";

export type MemberCourseEnrollmentProfile = {
  memberId: string;
  kind: MemberCourseEnrollmentKind;
  hasAssociatoRole: boolean;
  hasTutorWards: boolean;
  isEnrollmentDraft: boolean;
  hasTaxCode: boolean;
  quotaOk: boolean;
  needsPromoFlow: boolean;
  anagraficaCompleta: boolean;
};

function hasTaxCode(taxCode: string | null | undefined): boolean {
  return Boolean(String(taxCode ?? "").trim());
}

export async function classifyMemberForCourseEnrollment(
  client: Client,
  memberId: string,
): Promise<MemberCourseEnrollmentProfile | null> {
  const id = memberId.trim();
  if (!id) return null;

  const [
    { data: member, error: memberError },
    tutorWards,
    rolesRes,
    { data: quotaRpc },
  ] = await Promise.all([
    client
      .from("members")
      .select(
        "id, is_enrollment_draft, tax_code, gdpr_consent, enrolled_at, email",
      )
      .eq("id", id)
      .maybeSingle(),
    hasTutorWards(client, id),
    client
      .from("member_roles")
      .select("role")
      .eq("member_id", id)
      .is("revoked_at", null),
    client.rpc("member_quota_ok", {
      p_member_id: id,
      p_fiscal_year: currentFiscalYear(),
    }),
  ]);

  if (memberError || !member) return null;

  const roles = (rolesRes.data ?? []).map((row) => row.role);
  const hasAssociatoRole = roles.includes("associato");
  const hasTax = hasTaxCode(member.tax_code);
  const quotaOk = Boolean(quotaRpc);
  const isDraft = Boolean(member.is_enrollment_draft);
  const anagraficaCompleta =
    !isDraft &&
    hasTax &&
    Boolean(member.gdpr_consent || member.enrolled_at);

  let kind: MemberCourseEnrollmentKind;
  if (anagraficaCompleta && quotaOk && hasAssociatoRole) {
    kind = "associato_ok";
  } else if (isDraft) {
    kind = "draft";
  } else if (tutorWards && (!anagraficaCompleta || !hasAssociatoRole)) {
    kind = "tutor_with_wards";
  } else if (!hasTax || !anagraficaCompleta) {
    kind = "incomplete";
  } else if (tutorWards) {
    kind = "tutor_with_wards";
  } else {
    kind = "incomplete";
  }

  return {
    memberId: member.id,
    kind,
    hasAssociatoRole,
    hasTutorWards: tutorWards,
    isEnrollmentDraft: isDraft,
    hasTaxCode: hasTax,
    quotaOk,
    needsPromoFlow: kind !== "associato_ok",
    anagraficaCompleta,
  };
}