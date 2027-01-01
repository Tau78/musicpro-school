import { NextResponse } from "next/server";

import { getCurrentMemberWithRoles } from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import {
  isLessonsModuleEnabled,
  lessonsModuleApiDisabledBody,
} from "@/lib/lessons-module";
import { getApiAuthSupabase } from "@/lib/supabase/api-auth";

export async function requireLessonsTeacherApi(request: Request) {
  if (!isLessonsModuleEnabled()) {
    return {
      error: NextResponse.json(lessonsModuleApiDisabledBody(), { status: 503 }),
    };
  }

  const { supabase, user } = await getApiAuthSupabase(request);
  if (!supabase || !user) {
    return {
      error: NextResponse.json(
        { success: false, message: "Non autenticato." },
        { status: 401 },
      ),
    };
  }

  const member = await getCurrentMemberWithRoles(supabase);
  if (!member?.roles.includes(MemberRole.Docente)) {
    return {
      error: NextResponse.json(
        { success: false, message: "Solo per docenti." },
        { status: 403 },
      ),
    };
  }

  return { supabase, member };
}