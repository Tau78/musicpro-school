import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { eurosToCents } from "@/lib/nexi/cod-trans";
import { mintNexiPayment } from "@/lib/nexi/mint-payment";
import { buildQuotaReturnUrl, iscrizioneReturnBase } from "@/lib/nexi/return-urls";
import {
  findReusableNexiLessonPackAmongCandidates,
  resolveLessonPackMintAmounts,
} from "@/lib/nexi/lesson-pack-payment-link-core";

import type { LessonPackPaymentLinkResult } from "./lesson-pack-payment-link";

export async function findReusableEnrollmentLessonPackPayment(opts: {
  enrollmentId: string;
  intentId: string;
  memberId: string;
  amountEur: number;
  includeQuota: boolean;
}): Promise<{
  paymentId: string;
  url: string;
  stripeId?: string | null;
  reused: true;
} | null> {
  const enrollmentId = String(opts.enrollmentId || "").trim();
  const intentId = String(opts.intentId || "").trim();
  const memberId = String(opts.memberId || "").trim();
  if (!enrollmentId || !intentId || !memberId) return null;

  const targetCents = eurosToCents(opts.amountEur);
  if (!Number.isFinite(targetCents) || targetCents < 50) return null;

  const service = createServiceRoleClient();

  const { data: candidates, error } = await service
    .from("lesson_pack_payments")
    .select(
      "id, amount_eur, stripe_payment_link_url, stripe_payment_link_id, created_at, status",
    )
    .eq("member_id", memberId)
    .eq("enrollment_lesson_intent_id", intentId)
    .eq("status", "pending")
    .eq("method", "nexi")
    .eq("include_quota", opts.includeQuota)
    .not("stripe_payment_link_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) return null;

  return findReusableNexiLessonPackAmongCandidates({
    service,
    candidates,
    targetCents,
    expectedEnrollmentId: enrollmentId,
    enrollmentMetaVariant: "iscrizione_enrollment",
  });
}

/** Nexi pacchetto (+ quota opzionale) durante iscrizione associativa (senza course_enrollment). */
export async function createEnrollmentLessonPackPaymentLink(opts: {
  paymentId: string;
  enrollmentLessonIntentId: string;
  iscrizioneEnrollmentId: string;
  memberId: string;
  nome: string;
  cognome: string;
  packAmountEur: number;
  includeQuota: boolean;
  quotaAmountCents?: number;
  returnBaseUrl?: string;
  email?: string | null;
  idempotencyKey?: string;
}): Promise<LessonPackPaymentLinkResult> {
  const paymentId = String(opts.paymentId || "").trim();
  const intentId = String(opts.enrollmentLessonIntentId || "").trim();
  const enrollmentId = String(opts.iscrizioneEnrollmentId || "").trim();
  const memberId = String(opts.memberId || "").trim();

  if (!paymentId) {
    return { success: false, message: "ID pagamento mancante." };
  }
  if (!intentId) {
    return { success: false, message: "Intent lezioni mancante." };
  }
  if (!enrollmentId) {
    return { success: false, message: "ID iscrizione associativa mancante." };
  }
  if (!memberId) {
    return { success: false, message: "ID associato mancante." };
  }

  const amounts = resolveLessonPackMintAmounts({
    packAmountEur: opts.packAmountEur,
    includeQuota: opts.includeQuota,
    quotaAmountCents: opts.quotaAmountCents,
  });
  if (!amounts.ok) return amounts.result;

  const { totaleCents } = amounts;
  const nome = String(opts.nome || "").trim();
  const cognome = String(opts.cognome || "").trim();
  const importoDisplay = (totaleCents / 100).toFixed(2);
  const returnBase = (opts.returnBaseUrl || iscrizioneReturnBase()).trim();

  const returnUrl = buildQuotaReturnUrl(returnBase, {
    idIscrizione: enrollmentId,
    nome,
    cognome,
    importo: importoDisplay,
  });

  const description = opts.includeQuota
    ? "Iscrizione: pacchetto lezioni + quota associativa"
    : "Iscrizione: pacchetto lezioni";

  return mintNexiPayment({
    flow: "lesson_pack",
    amountCents: totaleCents,
    returnUrl,
    description,
    firstName: nome,
    lastName: cognome,
    email: opts.email,
    enrollmentId,
    memberId,
    lessonPackPaymentId: paymentId,
    metadata: {
      mp_flow: "lesson_pack",
      mp_payment_id: paymentId,
      mp_iscrizione_enrollment_id: enrollmentId,
      mp_enrollment_lesson_intent_id: intentId,
      mp_member_id: memberId,
      include_quota: opts.includeQuota,
      iscrizione_combined: true,
    },
  });
}