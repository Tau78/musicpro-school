import { NextResponse } from "next/server";

import {
  currentFiscalYear,
  listAnnualQuotaSettings,
  listMemberAnnualQuotas,
  listMembers,
} from "@musicpro/database";

import { canManageQuotas } from "@/lib/admin/roles";
import {
  ios12StaffError,
  isIos12StaffAuth,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";

export const dynamic = "force-dynamic";

const QUOTE_CAP = 200;

export async function GET(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canManageQuotas(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  const fiscalYear = currentFiscalYear();

  try {
    const [members, quotas, settings] = await Promise.all([
      listMembers(auth.supabase),
      listMemberAnnualQuotas(auth.supabase, { fiscalYear }),
      listAnnualQuotaSettings(auth.supabase),
    ]);

    const paidIds = new Set(
      quotas.filter((row) => Boolean(row.paidAt)).map((row) => row.memberId),
    );
    const amountEur =
      settings.find((row) => row.fiscalYear === fiscalYear)?.amountEur ?? null;

    const missing = members
      .filter(
        (member) =>
          member.isActive &&
          !member.isEnrollmentDraft &&
          !paidIds.has(member.id),
      )
      .slice(0, QUOTE_CAP)
      .map((member) => ({
        id: member.id,
        memberNumber: member.memberNumber,
        firstName: member.firstName,
        lastName: member.lastName,
        phone: member.phone,
        email: member.email,
        amountEur,
      }));

    return NextResponse.json({
      fiscalYear,
      amountEur,
      items: missing,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}
