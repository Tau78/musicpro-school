import { NextResponse } from "next/server";

import { listMembers } from "@musicpro/database";

import { canAccessMemberDesk } from "@/lib/admin/roles";
import {
  ios12StaffError,
  isIos12StaffAuth,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";

export const dynamic = "force-dynamic";

const MEMBER_SEARCH_CAP = 200;

export async function GET(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canAccessMemberDesk(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();

  try {
    const members = await listMembers(auth.supabase, q || undefined);
    return NextResponse.json({
      items: members.slice(0, MEMBER_SEARCH_CAP).map((member) => ({
        id: member.id,
        memberNumber: member.memberNumber,
        firstName: member.firstName,
        lastName: member.lastName,
        phone: member.phone,
        email: member.email,
        isActive: member.isActive,
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}
