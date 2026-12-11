import { listAnnualQuotaSettings } from "@musicpro/database";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { giftFiscalYear } from "./config";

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