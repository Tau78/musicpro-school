import {
  isMemberQuotaPaidForYear,
  listAnnualQuotaSettings,
} from "@musicpro/database";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { giftFiscalYear } from "./config";
import { giftQuotaChargeCents } from "./quota-charge";
import { normalizeGiftEmail } from "./sandbox-demo";

export type GiftQuotaCharge = {
  fiscalYear: number;
  /** Importo catalogo da annual_quota_settings (centesimi). */
  catalogCents: number;
  /** Importo da addebitare nell'ordine (0 se già pagata). */
  chargeCents: number;
  alreadyPaid: boolean;
  memberId: string | null;
};

export async function quotaCentsForGiftYear(): Promise<number> {
  const fiscalYear = giftFiscalYear();
  const db = createServiceRoleClient();
  const settings = await listAnnualQuotaSettings(db);
  const row = settings.find((s) => s.fiscalYear === fiscalYear);
  if (row?.amountEur != null) {
    return Math.round(row.amountEur * 100);
  }
  return 3500;
}

/** Quota da addebitare al beneficiario (email o member_id già noto). */
export async function resolveGiftQuotaCharge(input: {
  recipientEmail?: string | null;
  memberId?: string | null;
}): Promise<GiftQuotaCharge> {
  const fiscalYear = giftFiscalYear();
  const catalogCents = await quotaCentsForGiftYear();
  const db = createServiceRoleClient();

  let memberId = String(input.memberId ?? "").trim() || null;

  if (!memberId) {
    const email = normalizeGiftEmail(input.recipientEmail ?? "");
    if (email.includes("@")) {
      const { data } = await db
        .from("members")
        .select("id")
        .ilike("email", email)
        .limit(1)
        .maybeSingle();
      memberId = data?.id ?? null;
    }
  }

  if (!memberId) {
    return {
      fiscalYear,
      catalogCents,
      chargeCents: catalogCents,
      alreadyPaid: false,
      memberId: null,
    };
  }

  const alreadyPaid = await isMemberQuotaPaidForYear(db, memberId, fiscalYear);
  return {
    fiscalYear,
    catalogCents,
    chargeCents: giftQuotaChargeCents(catalogCents, alreadyPaid),
    alreadyPaid,
    memberId,
  };
}
