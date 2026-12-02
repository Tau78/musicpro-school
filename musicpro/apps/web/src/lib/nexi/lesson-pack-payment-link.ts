import { createServiceRoleClient } from "@/lib/supabase/service-role";

import { eurosToCents } from "@/lib/nexi/cod-trans";
import { mintNexiPayment } from "@/lib/nexi/mint-payment";
import {
  authPublicOrigin,
  isLocalDevOrigin,
} from "@/lib/auth/redirect-url";
import {
  findReusableNexiLessonPackAmongCandidates,
  LESSON_PACK_NEXI_FLOW,
  resolveLessonPackMintAmounts,
} from "@/lib/nexi/lesson-pack-payment-link-core";

export const LESSON_PACK_FLOW = LESSON_PACK_NEXI_FLOW;

export interface LessonPackPaymentLinkResult {
  success: boolean;
  url?: string;
  stripeId?: string;
  paymentId?: string;
  totaleCents?: number;
  message?: string;
}

export interface ReusableLessonPackPayment {
  paymentId: string;
  url: string;
  stripeId?: string | null;
  reused: true;
}

/**
 * Idempotency: same member/family/enrollment/amount pending with a still-valid
 * Nexi link → reuse row + URL, do not INSERT or mint again.
 */
export async function findReusableLessonPackPayment(opts: {
  memberId: string;
  familyKey: string;
  enrollmentId: string;
  amountEur: number;
  includeQuota: boolean;
}): Promise<ReusableLessonPackPayment | null> {
  const memberId = String(opts.memberId || "").trim();
  const familyKey = String(opts.familyKey || "").trim();
  const enrollmentId = String(opts.enrollmentId || "").trim();
  if (!memberId || !familyKey || !enrollmentId) return null;

  const targetCents = eurosToCents(opts.amountEur);
  if (!Number.isFinite(targetCents) || targetCents < 50) return null;

  const service = createServiceRoleClient();

  const { data: candidates, error } = await service
    .from("lesson_pack_payments")
    .select(
      "id, amount_eur, stripe_payment_link_url, stripe_payment_link_id, created_at",
    )
    .eq("member_id", memberId)
    .eq("family_key", familyKey)
    .eq("status", "pending")
    .eq("method", "nexi")
    .eq("include_quota", opts.includeQuota)
    .not("stripe_payment_link_url", "is", null)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) return null;

  return findReusableNexiLessonPackAmongCandidates({
    service,
    candidates,
    targetCents,
    expectedEnrollmentId: enrollmentId,
    enrollmentMetaVariant: "course_enrollment",
    flow: LESSON_PACK_FLOW,
  });
}

function usablePublicUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || isLocalDevOrigin(trimmed)) return "";
  return trimmed;
}

function buildLessonPackReturnUrl(optsReturnUrl?: string): string {
  const explicit = usablePublicUrl(optsReturnUrl || "");
  if (explicit) return explicit;
  return `${authPublicOrigin(process.env)}/admin/lezioni/rette?pagato=1`;
}

export async function createLessonPackPaymentLink(opts: {
  paymentId: string;
  enrollmentId: string;
  memberId: string;
  studentName: string;
  packAmountEur: number;
  includeQuota: boolean;
  quotaAmountCents?: number;
  returnUrl?: string;
  email?: string | null;
  idempotencyKey?: string;
}): Promise<LessonPackPaymentLinkResult> {
  const paymentId = String(opts.paymentId || "").trim();
  const enrollmentId = String(opts.enrollmentId || "").trim();
  const memberId = String(opts.memberId || "").trim();

  if (!paymentId) {
    return { success: false, message: "ID pagamento mancante." };
  }
  if (!enrollmentId) {
    return { success: false, message: "ID iscrizione corso mancante." };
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
  const studentName = String(opts.studentName || "").trim();
  const nameParts = studentName.split(/\s+/);
  const description = opts.includeQuota
    ? "Pacchetto lezioni + quota associativa"
    : "Pacchetto lezioni";

  return mintNexiPayment({
    flow: "lesson_pack",
    amountCents: totaleCents,
    returnUrl: buildLessonPackReturnUrl(opts.returnUrl),
    description,
    firstName: nameParts[0] || "",
    lastName: nameParts.slice(1).join(" ") || "",
    email: opts.email,
    memberId,
    lessonPackPaymentId: paymentId,
    metadata: {
      mp_flow: LESSON_PACK_FLOW,
      mp_payment_id: paymentId,
      mp_enrollment_id: enrollmentId,
      mp_member_id: memberId,
      include_quota: opts.includeQuota,
    },
  });
}