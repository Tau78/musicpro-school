import type { SupabaseClient } from "@supabase/supabase-js";

import { QUOTA_ASSOCIATIVA_CENTESIMI, eurosToCents } from "@/lib/nexi/cod-trans";

import type { LessonPackPaymentLinkResult } from "./lesson-pack-payment-link";

/** Max age for a reusable pending pack payment when nexi order has no expires_at. */
export const REUSABLE_PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const LESSON_PACK_NEXI_FLOW = "lesson_pack";

type PackPaymentCandidate = {
  id: string;
  amount_eur: number | string;
  stripe_payment_link_url: string | null;
  stripe_payment_link_id: string | null;
  created_at: string;
};

export type ReusablePackScanResult = {
  paymentId: string;
  url: string;
  stripeId?: string | null;
  reused: true;
};

export function enrollmentIdFromNexiPackOrderMeta(
  meta: Record<string, unknown>,
  variant: "course_enrollment" | "iscrizione_enrollment",
): string {
  if (variant === "iscrizione_enrollment") {
    return String(
      meta.mp_iscrizione_enrollment_id || meta.mp_enrollment_id || "",
    ).trim();
  }
  return String(meta.mp_enrollment_id || "").trim();
}

export async function findReusableNexiLessonPackAmongCandidates(opts: {
  service: SupabaseClient;
  candidates: PackPaymentCandidate[] | null | undefined;
  targetCents: number;
  expectedEnrollmentId: string;
  enrollmentMetaVariant: "course_enrollment" | "iscrizione_enrollment";
  flow?: string;
}): Promise<ReusablePackScanResult | null> {
  const flow = opts.flow ?? LESSON_PACK_NEXI_FLOW;
  if (!opts.candidates?.length) return null;

  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  for (const row of opts.candidates) {
    if (eurosToCents(Number(row.amount_eur)) !== opts.targetCents) continue;
    const packUrl = String(row.stripe_payment_link_url || "").trim();
    if (!packUrl) continue;

    const { data: order } = await opts.service
      .from("nexi_payment_orders")
      .select(
        "provider_payment_id, payment_link_url, expires_at, metadata, created_at",
      )
      .eq("lesson_pack_payment_id", row.id)
      .eq("flow", flow)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!order) continue;

    const meta =
      order.metadata && typeof order.metadata === "object"
        ? (order.metadata as Record<string, unknown>)
        : {};
    const orderEnrollment = enrollmentIdFromNexiPackOrderMeta(
      meta,
      opts.enrollmentMetaVariant,
    );
    if (orderEnrollment !== opts.expectedEnrollmentId) continue;

    if (order.expires_at) {
      if (String(order.expires_at) <= nowIso) continue;
    } else {
      const createdMs = new Date(
        String(order.created_at || row.created_at),
      ).getTime();
      if (
        !Number.isFinite(createdMs) ||
        now - createdMs > REUSABLE_PENDING_MAX_AGE_MS
      ) {
        continue;
      }
    }

    const url = String(order.payment_link_url || packUrl).trim();
    if (!url) continue;

    return {
      paymentId: row.id,
      url,
      stripeId:
        String(order.provider_payment_id || "").trim() ||
        row.stripe_payment_link_id,
      reused: true,
    };
  }

  return null;
}

export type LessonPackMintAmounts =
  | { ok: false; result: LessonPackPaymentLinkResult }
  | {
      ok: true;
      packCents: number;
      quotaCents: number;
      totaleCents: number;
    };

export function resolveLessonPackMintAmounts(opts: {
  packAmountEur: number;
  includeQuota: boolean;
  quotaAmountCents?: number;
}): LessonPackMintAmounts {
  const packCents = eurosToCents(opts.packAmountEur);
  if (!Number.isFinite(packCents) || packCents < 50) {
    return { ok: false, result: { success: false, message: "Importo pacchetto non valido." } };
  }

  const quotaCents = opts.includeQuota
    ? opts.quotaAmountCents != null
      ? parseInt(String(opts.quotaAmountCents), 10)
      : QUOTA_ASSOCIATIVA_CENTESIMI
    : 0;

  if (opts.includeQuota && (!Number.isFinite(quotaCents) || quotaCents < 50)) {
    return { ok: false, result: { success: false, message: "Importo quota non valido." } };
  }

  return {
    ok: true,
    packCents,
    quotaCents,
    totaleCents: packCents + quotaCents,
  };
}