import type { Database } from "@musicpro/database";

import { mintNexiPayment } from "@/lib/nexi/mint-payment";
import { buildGiftReturnUrl } from "@/lib/nexi/return-urls";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { findOrCreateGiftBeneficiaryMember } from "./beneficiary-member";
import { normalizeGiftDeliveryMode } from "./delivery-mode";
import {
  giftFiscalYear,
  giftPackHours,
  giftPackPriceCents,
  instrumentBySlug,
} from "./config";
import { quotaCentsForGiftYear } from "./quota-amount";
import type { GiftWizardPayload } from "./validators";
import { generateVoucherCode } from "./voucher-code";

export type MusicGiftOrderRow =
  Database["public"]["Tables"]["music_gift_orders"]["Row"];

function appOrigin(): string {
  return (
    process.env.SCHOOL_PUBLIC_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "https://school.musicproeventi.it"
  ).replace(/\/$/, "");
}

export async function createMusicGiftCheckout(
  payload: GiftWizardPayload,
): Promise<
  | { success: true; paymentUrl: string; orderId: string; voucherCode: string }
  | { success: false; message: string }
> {
  const instrument = instrumentBySlug(payload.instrumentSlug);
  if (!instrument) {
    return { success: false, message: "Strumento non valido." };
  }

  const fiscalYear = giftFiscalYear();
  const quotaCents = await quotaCentsForGiftYear();
  const packUnitCents = giftPackPriceCents();
  const packsCents = packUnitCents * payload.packCount;
  const totalCents = quotaCents + packsCents;
  const lessonCount = payload.packCount * giftPackHours();

  let beneficiary;
  try {
    beneficiary = await findOrCreateGiftBeneficiaryMember({
      firstName: payload.recipientFirstName,
      lastName: payload.recipientLastName,
      email: payload.recipientEmail,
      phone: payload.recipientPhone,
    });
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error ? err.message : "Errore anagrafica beneficiario.",
    };
  }

  const service = createServiceRoleClient();
  const voucherCode = generateVoucherCode();
  const now = new Date().toISOString();

  const insert: Database["public"]["Tables"]["music_gift_orders"]["Insert"] = {
    voucher_code: voucherCode,
    status: "pending_payment",
    buyer_first_name: payload.buyerFirstName,
    buyer_last_name: payload.buyerLastName,
    buyer_email: payload.buyerEmail,
    buyer_phone: payload.buyerPhone,
    recipient_first_name: payload.recipientFirstName,
    recipient_last_name: payload.recipientLastName,
    recipient_email: payload.recipientEmail,
    recipient_phone: payload.recipientPhone,
    beneficiary_member_id: beneficiary.id,
    pack_count: payload.packCount,
    lesson_count: lessonCount,
    instrument_slug: instrument.slug,
    instrument_label: instrument.voucherLine,
    personal_message: payload.personalMessage || null,
    delivery_mode:
      normalizeGiftDeliveryMode(payload.deliveryMode) ?? "buyer_print",
    fiscal_year: fiscalYear,
    quota_centesimi: quotaCents,
    packs_centesimi: packsCents,
    total_centesimi: totalCents,
    pending_pack_count: payload.packCount,
    beneficiary_notify_scheduled_at: payload.beneficiaryNotifyScheduledAt,
    updated_at: now,
  };

  const { data: order, error: insertError } = await service
    .from("music_gift_orders")
    .insert(insert)
    .select("*")
    .single();

  if (insertError || !order) {
    return {
      success: false,
      message: insertError?.message || "Impossibile creare l'ordine regalo.",
    };
  }

  const returnUrl = buildGiftReturnUrl(appOrigin(), {
    ordine: order.id,
    codice: voucherCode,
  });

  const mint = await mintNexiPayment({
    flow: "music_gift",
    amountCents: totalCents,
    returnUrl,
    description: `Regalo musica ${voucherCode}`,
    email: payload.buyerEmail,
    firstName: payload.buyerFirstName,
    lastName: payload.buyerLastName,
    memberId: beneficiary.id,
    musicGiftOrderId: order.id,
    metadata: {
      music_gift_order_id: order.id,
      voucher_code: voucherCode,
      buyer_email: payload.buyerEmail,
    },
  });

  if (!mint.success || !mint.url) {
    await service
      .from("music_gift_orders")
      .update({ status: "cancelled", updated_at: now })
      .eq("id", order.id);
    return {
      success: false,
      message: mint.message || "Impossibile avviare il pagamento.",
    };
  }

  await service
    .from("music_gift_orders")
    .update({
      nexi_cod_trans: mint.paymentId ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  return {
    success: true,
    paymentUrl: mint.url,
    orderId: order.id,
    voucherCode,
  };
}

export async function loadMusicGiftOrder(
  orderId: string,
): Promise<MusicGiftOrderRow | null> {
  const id = orderId.trim();
  if (!id) return null;
  const service = createServiceRoleClient();
  const { data } = await service
    .from("music_gift_orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return data ?? null;
}