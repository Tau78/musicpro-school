import { NextResponse } from "next/server";

import { createQuotaPaymentCheckout } from "@musicpro/database";

import { isFrontDesk } from "@/lib/admin/roles";
import { authPublicOrigin, isLocalDevOrigin } from "@/lib/auth/redirect-url";
import { ios12ReturnPath } from "@/lib/ios12-return";
import {
  ios12StaffError,
  isIos12StaffAuth,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";
import { createNexiQuotaMultiPaymentLink } from "@/lib/nexi/quota-multi-payment-link";

export const dynamic = "force-dynamic";

interface Body {
  memberId?: string;
  fiscalYear?: number;
  returnPath?: string;
}

export async function POST(request: Request) {
  try {
    const auth = await requireIos12Staff(request);
    if (!isIos12StaffAuth(auth)) return auth;
    if (!isFrontDesk(auth.member.roles)) {
      return ios12StaffError("Non autorizzato.", 403);
    }

    let body: Body;
    try {
      body = (await request.json()) as Body;
    } catch {
      return ios12StaffError("Richiesta non valida.", 400);
    }

    const memberId = String(body.memberId || "").trim();
    if (!memberId) {
      return ios12StaffError("Associato mancante.", 400);
    }

    const checkout = await createQuotaPaymentCheckout(auth.supabase, {
      memberIds: [memberId],
      fiscalYear: body.fiscalYear,
    });

    if (
      !checkout.success ||
      !checkout.quotaPaymentId ||
      checkout.totalAmountEur == null ||
      checkout.fiscalYear == null
    ) {
      return ios12StaffError(
        checkout.errorMessage ?? "Impossibile creare il pagamento quota.",
        400,
      );
    }

    const requestOrigin =
      request.headers.get("origin") || new URL(request.url).origin || "";
    const origin =
      requestOrigin && !isLocalDevOrigin(requestOrigin)
        ? requestOrigin.replace(/\/$/, "")
        : authPublicOrigin(process.env);
    const ios12Return = ios12ReturnPath(body.returnPath);
    const returnBase = ios12Return
      ? `${origin.replace(/\/$/, "")}${ios12Return}`
      : `${origin.replace(/\/$/, "")}/dashboard`;

    const linkRes = await createNexiQuotaMultiPaymentLink({
      quotaPaymentId: checkout.quotaPaymentId,
      paidByMemberId: auth.member.id,
      memberIds: [memberId],
      fiscalYear: checkout.fiscalYear,
      totalAmountEur: checkout.totalAmountEur,
      memberCount: 1,
      returnBaseUrl: returnBase,
      idempotencyKey: `admin-quota-${checkout.quotaPaymentId}`,
    });

    if (!linkRes.success || !linkRes.url) {
      return ios12StaffError(
        linkRes.message ?? "Impossibile creare il link di pagamento.",
        400,
      );
    }

    return NextResponse.json({
      success: true,
      url: linkRes.url,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}
