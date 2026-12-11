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
import { resolveGiftQuotaCharge } from "./quota-amount";
import { isGiftMusicSandboxBuyerEmail } from "./sandbox-demo";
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
  const packUnitCents = giftPackPriceCents();
  const packsCents = packUnitCents * payload.packCount;
  const lessonCount = payload.packCount * giftPackHours();

  const sandboxDemo = isGiftMusicSandboxBuyerEmail(payload.buyerEmail);

  let beneficiary;
  try {
    beneficiary = await findOrCreateGiftBeneficiaryMember({
      firstName: payload.recipientFirstName,
      lastName: payload.recipientLastName,
      email: payload.recipientEmail,
      phone: payload.recipientPhone,
      sandboxDemo,
    });
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error ? err.message : "Errore anagrafica beneficiario.",
    };
  }

  const quota = await resolveGiftQuotaCharge({
    memberId: beneficiary.id,
    recipientEmail: payload.recipientEmail,
  });
  const quotaCents = quota.chargeCents;
  const totalCents = quotaCents + packsCents;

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

  if (sandboxDemo) {
    return completeSandboxMusicGiftCheckout({
      service,
      orderId: order.id,
      voucherCode,
      amountCents: totalCents,
      grazieUrl: returnUrl,
    });
  }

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

async function completeSandboxMusicGiftCheckout(input: {
  service: ReturnType<typeof createServiceRoleClient>;
  orderId: string;
  voucherCode: string;
  amountCents: number;
  grazieUrl: string;
}): Promise<
  | { success: true; paymentUrl: string; orderId: string; voucherCode: string }
  | { success: false; message: string }
> {
  const sandboxCodTrans = `SANDBOX-DEMO-${input.voucherCode}`.slice(0, 30);

  const { data: rpcRaw, error: rpcError } = await input.service.rpc(
    "apply_music_gift_payment" as never,
    {
      p_gift_order_id: input.orderId,
      p_amount_cents: input.amountCents,
    } as never,
  );

  const rpc =
    rpcRaw && typeof rpcRaw === "object" && !Array.isArray(rpcRaw)
      ? (rpcRaw as { success?: boolean; message?: string })
      : null;
  const ok = !rpcError && rpc?.success === true;

  if (!ok) {
    const message =
      rpcError?.message ||
      (typeof rpc?.message === "string" ? rpc.message : null) ||
      "Impossibile chiudere l'ordine demo.";
    await input.service
      .from("music_gift_orders")
      .update({
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.orderId);
    return { success: false, message };
  }

  await input.service
    .from("music_gift_orders")
    .update({
      nexi_cod_trans: sandboxCodTrans,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.orderId);

  // Best-effort: ricevute TEST + email acquirente; non bloccare la grazie page.
  // Dynamic import evita ciclo gift-order-service ↔ gift-email.
  try {
    const { completeMusicGiftOrderEmails } = await import("./gift-email");
    await completeMusicGiftOrderEmails(input.orderId);
  } catch {
    /* ignore — ordine già paid */
  }

  return {
    success: true,
    paymentUrl: input.grazieUrl,
    orderId: input.orderId,
    voucherCode: input.voucherCode,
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