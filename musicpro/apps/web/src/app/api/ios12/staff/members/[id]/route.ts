import { NextResponse } from "next/server";

import {
  currentFiscalYear,
  getMemberById,
  getMemberCreditBalance,
  isMemberQuotaPaidForYear,
  listMemberAnnualQuotas,
} from "@musicpro/database";

import { canAccessMemberDesk, canManageMembers } from "@/lib/admin/roles";
import {
  ios12StaffError,
  isIos12StaffAuth,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const memberId = String(id || "").trim();
  if (!memberId) {
    return ios12StaffError("Associato mancante.", 400);
  }

  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canAccessMemberDesk(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  try {
    const member = await getMemberById(auth.supabase, memberId);
    if (!member) {
      return ios12StaffError("Associato non trovato.", 404);
    }

    const fiscalYear = currentFiscalYear();
    const [quotaPaid, quotas, credits] = await Promise.all([
      isMemberQuotaPaidForYear(auth.supabase, memberId, fiscalYear),
      listMemberAnnualQuotas(auth.supabase, {
        memberId,
        fiscalYear,
      }),
      getMemberCreditBalance(auth.supabase, memberId).catch(() => null),
    ]);

    const yearQuota = quotas[0] ?? null;
    const fullDetail = canManageMembers(auth.member.roles);

    const summary = {
      id: member.id,
      memberNumber: member.memberNumber,
      firstName: member.firstName,
      lastName: member.lastName,
      phone: member.phone,
      email: member.email,
      isActive: member.isActive,
      credits: credits
        ? {
            available: credits.available,
            held: credits.held,
            total: credits.total,
          }
        : null,
      quota: {
        fiscalYear,
        paid: quotaPaid,
        paidAt: yearQuota?.paidAt ?? null,
        amountPaidEur: yearQuota?.amountPaidEur ?? null,
        amountDueEur: yearQuota?.amountDueEur ?? null,
      },
    };

    if (!fullDetail) {
      return NextResponse.json({ member: summary, fullDetail: false });
    }

    return NextResponse.json({
      member: {
        ...summary,
        enrolledAt: member.enrolledAt,
        birthPlace: member.birthPlace,
        birthProvince: member.birthProvince,
        birthDate: member.birthDate,
        addressStreet: member.addressStreet,
        addressPostalCode: member.addressPostalCode,
        addressCity: member.addressCity,
        addressProvince: member.addressProvince,
        taxCode: member.taxCode,
        isEnrollmentDraft: member.isEnrollmentDraft,
        isTestAccount: member.isTestAccount,
      },
      fullDetail: true,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}
