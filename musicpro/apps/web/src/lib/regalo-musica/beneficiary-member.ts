import type { Database } from "@musicpro/database";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

type Db = ReturnType<typeof createServiceRoleClient>;
type MemberRow = Database["public"]["Tables"]["members"]["Row"];

const MAGIC_LINK_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;

async function findMemberByEmail(db: Db, email: string): Promise<MemberRow | null> {
  const { data } = await db
    .from("members")
    .select("*")
    .ilike("email", email)
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

/** Bozza associato minimale per il beneficiario del regalo (quota post-pagamento). */
export async function findOrCreateGiftBeneficiaryMember(input: {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** Demo/sandbox: non riusare associati reali; bozze marcate is_test_account. */
  sandboxDemo?: boolean;
}): Promise<MemberRow> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw new Error("Email beneficiario non valida.");
  }

  const db = createServiceRoleClient();
  const existing = await findMemberByEmail(db, email);
  const phone = input.phone.trim() || null;
  const sandboxDemo = Boolean(input.sandboxDemo);

  if (existing) {
    if (sandboxDemo && !existing.is_test_account) {
      throw new Error(
        "In modalità demo usa un'email fittizia per chi riceve il regalo (non un associato reale).",
      );
    }
    const patch: Database["public"]["Tables"]["members"]["Update"] = {
      first_name: input.firstName.trim() || existing.first_name,
      last_name: input.lastName.trim() || existing.last_name,
      phone: phone || existing.phone,
    };
    if (existing.is_enrollment_draft) {
      patch.draft_expires_at = new Date(Date.now() + MAGIC_LINK_TTL_MS).toISOString();
    }
    const { data, error } = await db
      .from("members")
      .update(patch)
      .eq("id", existing.id)
      .select("*")
      .single();
    if (error || !data) {
      throw new Error(error?.message || "Impossibile aggiornare il beneficiario.");
    }
    return data;
  }

  const { data, error } = await db
    .from("members")
    .insert({
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
      email,
      phone,
      is_enrollment_draft: true,
      member_number: null,
      draft_expires_at: new Date(Date.now() + MAGIC_LINK_TTL_MS).toISOString(),
      is_active: true,
      is_test_account: sandboxDemo,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Impossibile creare il beneficiario.");
  }
  return data;
}