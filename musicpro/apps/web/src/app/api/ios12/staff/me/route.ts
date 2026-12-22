import { NextResponse } from "next/server";

import { isFrontDesk } from "@/lib/admin/roles";
import {
  buildIos12StaffCan,
  isIos12StaffAuth,
  loadIos12DocumentiFlags,
  loadIos12StaffSession,
  staffDesk,
} from "@/lib/ios12-staff-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await loadIos12StaffSession(request);
  if (!isIos12StaffAuth(session)) return session;

  const { supabase, member } = session;
  if (!isFrontDesk(member.roles)) {
    return NextResponse.json({ staff: false });
  }

  const flags = await loadIos12DocumentiFlags(supabase);
  return NextResponse.json({
    staff: true,
    member: {
      id: member.id,
      firstName: member.firstName,
      lastName: member.lastName,
      email: member.email,
    },
    roles: member.roles,
    desk: staffDesk(member.roles),
    can: buildIos12StaffCan(member.roles, flags),
  });
}
