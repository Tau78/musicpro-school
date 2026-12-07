import { escapeIlikePattern, memberSearchTokens } from "@musicpro/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

import { grantMemberRole } from "./member-roles";
import type { Database } from "./types/database";

type MembersClient = SupabaseClient<Database>;

export interface MemberSummary {
  id: string;
  memberNumber: number | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  telegramChatId: string | null;
  isActive: boolean;
  isEnrollmentDraft: boolean;
  draftExpiresAt: string | null;
}

export interface MemberDetail {
  id: string;
  memberNumber: number | null;
  enrolledAt: string | null;
  firstName: string;
  lastName: string;
  birthPlace: string | null;
  birthProvince: string | null;
  birthDate: string | null;
  addressStreet: string | null;
  addressPostalCode: string | null;
  addressCity: string | null;
  addressProvince: string | null;
  taxCode: string | null;
  phone: string | null;
  email: string | null;
  legacyTutorMemberNumber: number | null;
  legacyTutorFullName: string | null;
  manualTutorFirstName: string | null;
  manualTutorLastName: string | null;
  manualTutorPhone: string | null;
  manualTutorEmail: string | null;
  manualTutorTaxCode: string | null;
  telegramChatId: string | null;
  gdprConsent: boolean;
  gdprConsentAt: string | null;
  photoConsent: boolean;
  photoConsentAt: string | null;
  mailingOptIn: boolean;
  mailingOptInAt: string | null;
  isActive: boolean;
  /** Escluso da totali crediti in circolazione; ricevute/notule serie TEST. */
  isTestAccount: boolean;
  isEnrollmentDraft: boolean;
  draftExpiresAt: string | null;
  membershipCardPickedUpAt: string | null;
  gadgetsPickedUpAt: string | null;
}

export type MemberInput = Omit<
  MemberDetail,
  "id" | "isEnrollmentDraft" | "draftExpiresAt"
>;

type MemberRow = {
  id: string;
  member_number: number | null;
  enrolled_at: string | null;
  first_name: string;
  last_name: string;
  birth_place: string | null;
  birth_province: string | null;
  birth_date: string | null;
  address_street: string | null;
  address_postal_code: string | null;
  address_city: string | null;
  address_province: string | null;
  tax_code: string | null;
  phone: string | null;
  email: string | null;
  legacy_tutor_member_number: number | null;
  legacy_tutor_full_name: string | null;
  manual_tutor_first_name: string | null;
  manual_tutor_last_name: string | null;
  manual_tutor_phone: string | null;
  manual_tutor_email: string | null;
  manual_tutor_tax_code: string | null;
  telegram_chat_id: string | null;
  gdpr_consent: boolean;
  gdpr_consent_at: string | null;
  photo_consent: boolean;
  photo_consent_at: string | null;
  mailing_opt_in: boolean;
  mailing_opt_in_at: string | null;
  is_active: boolean;
  is_test_account: boolean;
  is_enrollment_draft: boolean;
  draft_expires_at: string | null;
  membership_card_picked_up_at: string | null;
  gadgets_picked_up_at: string | null;
};

const MEMBER_LIST_COLUMNS =
  "id, member_number, first_name, last_name, phone, email, telegram_chat_id, is_active, is_enrollment_draft, draft_expires_at";

const MEMBER_DETAIL_COLUMNS =
  "id, member_number, enrolled_at, first_name, last_name, birth_place, birth_province, birth_date, address_street, address_postal_code, address_city, address_province, tax_code, phone, email, legacy_tutor_member_number, legacy_tutor_full_name, manual_tutor_first_name, manual_tutor_last_name, manual_tutor_phone, manual_tutor_email, manual_tutor_tax_code, telegram_chat_id, gdpr_consent, gdpr_consent_at, photo_consent, photo_consent_at, mailing_opt_in, mailing_opt_in_at, is_active, is_test_account, is_enrollment_draft, draft_expires_at, membership_card_picked_up_at, gadgets_picked_up_at";

function mapMemberSummary(row: MemberRow): MemberSummary {
  return {
    id: row.id,
    memberNumber: row.member_number,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    email: row.email,
    telegramChatId: row.telegram_chat_id,
    isActive: row.is_active,
    isEnrollmentDraft: Boolean(row.is_enrollment_draft),
    draftExpiresAt: row.draft_expires_at ?? null,
  };
}

function mapMemberDetail(row: MemberRow): MemberDetail {
  return {
    id: row.id,
    memberNumber: row.member_number,
    enrolledAt: row.enrolled_at,
    firstName: row.first_name,
    lastName: row.last_name,
    birthPlace: row.birth_place,
    birthProvince: row.birth_province,
    birthDate: row.birth_date,
    addressStreet: row.address_street,
    addressPostalCode: row.address_postal_code,
    addressCity: row.address_city,
    addressProvince: row.address_province,
    taxCode: row.tax_code,
    phone: row.phone,
    email: row.email,
    legacyTutorMemberNumber: row.legacy_tutor_member_number,
    legacyTutorFullName: row.legacy_tutor_full_name,
    manualTutorFirstName: row.manual_tutor_first_name,
    manualTutorLastName: row.manual_tutor_last_name,
    manualTutorPhone: row.manual_tutor_phone,
    manualTutorEmail: row.manual_tutor_email,
    manualTutorTaxCode: row.manual_tutor_tax_code,
    telegramChatId: row.telegram_chat_id,
    gdprConsent: row.gdpr_consent,
    gdprConsentAt: row.gdpr_consent_at,
    photoConsent: Boolean(row.photo_consent),
    photoConsentAt: row.photo_consent_at ?? null,
    mailingOptIn: row.mailing_opt_in !== false,
    mailingOptInAt: row.mailing_opt_in_at ?? null,
    isActive: row.is_active,
    isTestAccount: Boolean(row.is_test_account),
    isEnrollmentDraft: Boolean(row.is_enrollment_draft),
    draftExpiresAt: row.draft_expires_at ?? null,
    membershipCardPickedUpAt: row.membership_card_picked_up_at ?? null,
    gadgetsPickedUpAt: row.gadgets_picked_up_at ?? null,
  };
}

function memberInputToRow(input: MemberInput): Record<string, unknown> {
  return {
    member_number: input.memberNumber,
    enrolled_at: input.enrolledAt || null,
    first_name: input.firstName.trim(),
    last_name: input.lastName.trim(),
    birth_place: emptyToNull(input.birthPlace),
    birth_province: emptyToNull(input.birthProvince),
    birth_date: input.birthDate || null,
    address_street: emptyToNull(input.addressStreet),
    address_postal_code: emptyToNull(input.addressPostalCode),
    address_city: emptyToNull(input.addressCity),
    address_province: emptyToNull(input.addressProvince),
    tax_code: emptyToNull(input.taxCode),
    phone: emptyToNull(input.phone),
    email: emptyToNull(input.email),
    legacy_tutor_member_number: input.legacyTutorMemberNumber,
    legacy_tutor_full_name: emptyToNull(input.legacyTutorFullName),
    manual_tutor_first_name: emptyToNull(input.manualTutorFirstName),
    manual_tutor_last_name: emptyToNull(input.manualTutorLastName),
    manual_tutor_phone: emptyToNull(input.manualTutorPhone),
    manual_tutor_email: emptyToNull(input.manualTutorEmail),
    manual_tutor_tax_code: emptyToNull(input.manualTutorTaxCode),
    telegram_chat_id: emptyToNull(input.telegramChatId),
    gdpr_consent: input.gdprConsent,
    gdpr_consent_at: input.gdprConsent ? input.gdprConsentAt ?? new Date().toISOString() : null,
    photo_consent: input.photoConsent,
    photo_consent_at: input.photoConsent
      ? input.photoConsentAt ?? new Date().toISOString()
      : null,
    mailing_opt_in: input.mailingOptIn,
    mailing_opt_in_at: input.mailingOptInAt ?? new Date().toISOString(),
    is_active: input.isActive,
    is_test_account: input.isTestAccount,
    membership_card_picked_up_at: input.membershipCardPickedUpAt,
    gadgets_picked_up_at: input.gadgetsPickedUpAt,
  };
}

function emptyToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export async function listMembers(
  client: MembersClient,
  search?: string,
): Promise<MemberSummary[]> {
  let query = client
    .from("members")
    .select(MEMBER_LIST_COLUMNS)
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  const term = search?.trim();
  if (term) {
    const tokens = memberSearchTokens(term);
    const useTokens = tokens.length > 0 ? tokens : [term.toLowerCase()];
    for (const token of useTokens) {
      const escaped = escapeIlikePattern(token);
      query = query.or(
        `first_name.ilike.%${escaped}%,last_name.ilike.%${escaped}%,email.ilike.%${escaped}%`,
      );
    }
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Impossibile caricare gli associati: ${error.message}`);
  }

  return ((data ?? []) as MemberRow[]).map(mapMemberSummary);
}

/** Full anagrafica for printable associates book / exports. */
export async function listMembersDetail(
  client: MembersClient,
): Promise<MemberDetail[]> {
  const { data, error } = await client
    .from("members")
    .select(MEMBER_DETAIL_COLUMNS)
    .order("last_name", { ascending: true })
    .order("first_name", { ascending: true });

  if (error) {
    throw new Error(`Impossibile caricare gli associati: ${error.message}`);
  }

  return ((data ?? []) as MemberRow[]).map(mapMemberDetail);
}

export async function getMemberById(
  client: MembersClient,
  id: string,
): Promise<MemberDetail | null> {
  const { data, error } = await client
    .from("members")
    .select(MEMBER_DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Impossibile caricare l'associato: ${error.message}`);
  }

  if (!data) return null;

  return mapMemberDetail(data as MemberRow);
}

export async function getNextMemberNumber(
  client: MembersClient,
): Promise<number> {
  const { data, error } = await client
    .from("members")
    .select("member_number")
    .not("member_number", "is", null)
    .order("member_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Impossibile calcolare il numero associato: ${error.message}`);
  }

  const max = (data as { member_number: number } | null)?.member_number ?? 0;
  return max + 1;
}

export interface MemberMutationResult {
  success: boolean;
  id?: string;
  errorMessage?: string;
}

export async function createMember(
  client: MembersClient,
  input: MemberInput,
): Promise<MemberMutationResult> {
  const { data, error } = await client
    .from("members")
    .insert(memberInputToRow(input) as never)
    .select("id")
    .single();

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  const id = (data as { id: string }).id;

  // createMember è usato dall'admin: ogni anagrafica è un associato.
  const roleResult = await grantMemberRole(client, id, "associato", null);
  if (!roleResult.success) {
    return {
      success: false,
      id,
      errorMessage:
        roleResult.errorMessage ??
        "Anagrafica creata, ma ruolo associato non assegnato.",
    };
  }

  return {
    success: true,
    id,
  };
}

export async function updateMember(
  client: MembersClient,
  id: string,
  input: MemberInput,
): Promise<MemberMutationResult> {
  const { error } = await client
    .from("members")
    .update(memberInputToRow(input) as never)
    .eq("id", id);

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  return { success: true, id };
}

/** Self-service profile fields (RLS members_update_own). Does not touch staff-only flags. */
export type OwnProfilePatch = {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
  birthPlace?: string | null;
  birthProvince?: string | null;
  birthDate?: string | null;
  addressStreet?: string | null;
  addressPostalCode?: string | null;
  addressCity?: string | null;
  addressProvince?: string | null;
  taxCode?: string | null;
  photoConsent?: boolean;
  mailingOptIn?: boolean;
  /** Solo self-service onboarding / profilo: accettazione informativa privacy. */
  gdprConsent?: boolean;
};

function buildOwnProfileRow(patch: OwnProfilePatch): Record<string, unknown> {
  const row: Record<string, unknown> = {};

  if (patch.firstName !== undefined) row.first_name = patch.firstName.trim();
  if (patch.lastName !== undefined) row.last_name = patch.lastName.trim();
  if (patch.phone !== undefined) row.phone = emptyToNull(patch.phone);
  if (patch.birthPlace !== undefined) row.birth_place = emptyToNull(patch.birthPlace);
  if (patch.birthProvince !== undefined)
    row.birth_province = emptyToNull(patch.birthProvince);
  if (patch.birthDate !== undefined) row.birth_date = patch.birthDate || null;
  if (patch.addressStreet !== undefined)
    row.address_street = emptyToNull(patch.addressStreet);
  if (patch.addressPostalCode !== undefined)
    row.address_postal_code = emptyToNull(patch.addressPostalCode);
  if (patch.addressCity !== undefined) row.address_city = emptyToNull(patch.addressCity);
  if (patch.addressProvince !== undefined)
    row.address_province = emptyToNull(patch.addressProvince);
  if (patch.taxCode !== undefined) row.tax_code = emptyToNull(patch.taxCode);
  if (patch.photoConsent !== undefined) {
    row.photo_consent = patch.photoConsent;
    row.photo_consent_at = patch.photoConsent ? new Date().toISOString() : null;
  }
  if (patch.mailingOptIn !== undefined) {
    row.mailing_opt_in = patch.mailingOptIn;
    row.mailing_opt_in_at = new Date().toISOString();
  }
  if (patch.gdprConsent !== undefined) {
    row.gdpr_consent = patch.gdprConsent;
    row.gdpr_consent_at = patch.gdprConsent
      ? new Date().toISOString()
      : null;
  }

  return row;
}

export async function updateOwnProfile(
  client: MembersClient,
  memberId: string,
  patch: OwnProfilePatch,
): Promise<MemberMutationResult> {
  const row = buildOwnProfileRow(patch);

  if (Object.keys(row).length === 0) {
    return { success: true, id: memberId };
  }

  const { error } = await client.from("members").update(row as never).eq("id", memberId);

  if (error) {
    return { success: false, errorMessage: error.message };
  }

  return { success: true, id: memberId };
}

export type TutorWardSummary = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  taxCode: string | null;
  birthDate: string | null;
  birthPlace: string | null;
  birthProvince: string | null;
  addressStreet: string | null;
  addressPostalCode: string | null;
  addressCity: string | null;
  addressProvince: string | null;
  isEnrollmentDraft: boolean;
};

/** Tutorati collegati via `tutor_links` (SELECT già permesso da RLS). */
export async function listTutorWards(
  client: MembersClient,
  tutorMemberId: string,
): Promise<TutorWardSummary[]> {
  // tutor_links non è ancora nei tipi generati.
  const untyped = client as unknown as SupabaseClient;
  const { data: links, error: linkError } = await untyped
    .from("tutor_links")
    .select("ward_member_id")
    .eq("tutor_member_id", tutorMemberId);

  if (linkError) {
    throw new Error(linkError.message || "Impossibile caricare i tutorati.");
  }

  const wardIds = [
    ...new Set(
      ((links ?? []) as { ward_member_id: string }[]).map(
        (row) => row.ward_member_id,
      ),
    ),
  ];
  if (wardIds.length === 0) return [];

  const { data, error } = await client
    .from("members")
    .select(
      "id, first_name, last_name, email, phone, tax_code, birth_date, birth_place, birth_province, address_street, address_postal_code, address_city, address_province, is_enrollment_draft",
    )
    .in("id", wardIds)
    .order("last_name", { ascending: true });

  if (error) {
    throw new Error(error.message || "Impossibile caricare i tutorati.");
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    taxCode: row.tax_code,
    birthDate: row.birth_date,
    birthPlace: row.birth_place,
    birthProvince: row.birth_province,
    addressStreet: row.address_street,
    addressPostalCode: row.address_postal_code,
    addressCity: row.address_city,
    addressProvince: row.address_province,
    isEnrollmentDraft: Boolean(row.is_enrollment_draft),
  }));
}

/** Tutore aggiorna anagrafica del tutorato (RLS `members_update_tutor_wards`). */
export async function updateWardProfile(
  client: MembersClient,
  tutorMemberId: string,
  wardMemberId: string,
  patch: OwnProfilePatch,
): Promise<MemberMutationResult> {
  if (tutorMemberId === wardMemberId) {
    return updateOwnProfile(client, wardMemberId, patch);
  }

  const untyped = client as unknown as SupabaseClient;
  const { data: link, error: linkError } = await untyped
    .from("tutor_links")
    .select("ward_member_id")
    .eq("tutor_member_id", tutorMemberId)
    .eq("ward_member_id", wardMemberId)
    .maybeSingle();

  if (linkError) {
    return { success: false, errorMessage: linkError.message };
  }
  if (!link) {
    return {
      success: false,
      errorMessage: "Non sei tutore di questo allievo.",
    };
  }

  const row = buildOwnProfileRow(patch);
  // Tutore non gestisce mailing/photo consent del tutorato da qui.
  delete row.mailing_opt_in;
  delete row.mailing_opt_in_at;
  delete row.photo_consent;
  delete row.photo_consent_at;

  if (Object.keys(row).length === 0) {
    return { success: true, id: wardMemberId };
  }

  const { error } = await client
    .from("members")
    .update(row as never)
    .eq("id", wardMemberId);

  if (error) {
    return { success: false, errorMessage: error.message };
  }

  return { success: true, id: wardMemberId };
}

export async function deleteMember(
  client: MembersClient,
  id: string,
): Promise<MemberMutationResult> {
  const { error } = await client.from("members").delete().eq("id", id);

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  return { success: true };
}
