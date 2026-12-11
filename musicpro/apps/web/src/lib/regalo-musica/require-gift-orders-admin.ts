import { NextResponse } from "next/server";

import { getCurrentMemberWithRoles } from "@musicpro/database";

import { canManageMembers } from "@/lib/admin/roles";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function requireGiftOrdersAdmin() {
  const supabase = await createClient();
  const currentMember = await getCurrentMemberWithRoles(supabase);
  if (!currentMember || !canManageMembers(currentMember.roles)) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, message: "Non autorizzato." },
        { status: 403 },
      ),
    };
  }
  return {
    ok: true as const,
    actorId: currentMember.id,
    service: createServiceRoleClient(),
  };
}