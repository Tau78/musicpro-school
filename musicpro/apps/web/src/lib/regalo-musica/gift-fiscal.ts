import {
  emitFiscalReceiptForMusicGiftPacks,
  emitFiscalReceiptForQuotaPayment,
  getFiscalReceipt,
} from "@musicpro/database";

import {
  fiscalReceiptEnrollmentAttachment,
} from "@/lib/lezioni/issue-receipt-copy";
import type { EnrollmentAttachment } from "@/lib/iscrizione/email-transport";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { giftPackHours } from "./config";
import type { MusicGiftOrderRow } from "./gift-order-service";

export async function issueMusicGiftFiscalReceipts(
  order: MusicGiftOrderRow,
): Promise<{ success: boolean; message?: string }> {
  const service = createServiceRoleClient();
  const issuedOn =
    order.paid_at?.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
  const buyerName =
    `${order.buyer_first_name} ${order.buyer_last_name}`.trim();

  let quotaId = order.quota_fiscal_receipt_id;
  // Ordine senza quota (beneficiario già in regola): niente ricevuta quota.
  if (!quotaId && order.quota_centesimi > 0) {
    const qu = await emitFiscalReceiptForQuotaPayment(service, {
      memberId: order.beneficiary_member_id,
      fiscalYear: order.fiscal_year,
    });
    if (!qu.success || !qu.id) {
      return {
        success: false,
        message: qu.errorMessage || "Ricevuta quota non emessa.",
      };
    }
    quotaId = qu.id;
  }

  let packId = order.pack_fiscal_receipt_id;
  if (!packId) {
    const pack = await emitFiscalReceiptForMusicGiftPacks(service, {
      orderId: order.id,
      memberId: order.beneficiary_member_id,
      payeeName: buyerName,
      payeeEmail: order.buyer_email,
      amountEur: order.packs_centesimi / 100,
      packCount: order.pack_count,
      hoursPerPack: giftPackHours(),
      issuedOn,
    });
    if (!pack.success || !pack.id) {
      return {
        success: false,
        message: pack.errorMessage || "Ricevuta pacchetti non emessa.",
      };
    }
    packId = pack.id;
  }

  if (
    quotaId !== order.quota_fiscal_receipt_id ||
    packId !== order.pack_fiscal_receipt_id
  ) {
    await service
      .from("music_gift_orders")
      .update({
        quota_fiscal_receipt_id: quotaId,
        pack_fiscal_receipt_id: packId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id);
  }

  return { success: true };
}

export async function fiscalAttachmentsForGiftOrder(
  order: MusicGiftOrderRow,
): Promise<EnrollmentAttachment[]> {
  const service = createServiceRoleClient();
  const out: EnrollmentAttachment[] = [];
  for (const id of [
    order.quota_fiscal_receipt_id,
    order.pack_fiscal_receipt_id,
  ]) {
    if (!id) continue;
    const row = await getFiscalReceipt(service, id);
    if (!row || row.status !== "emessa") continue;
    out.push(await fiscalReceiptEnrollmentAttachment(row));
  }
  return out;
}