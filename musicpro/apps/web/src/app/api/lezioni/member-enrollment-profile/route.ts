import { NextResponse } from "next/server";

import {
  classifyMemberForCourseEnrollment,
  getCurrentMemberWithRoles,
} from "@musicpro/database";

import { isFrontDesk } from "@/lib/admin/roles";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const memberId = new URL(request.url).searchParams.get("memberId")?.trim();
  if (!memberId) {
    return NextResponse.json(
      { success: false, message: "memberId obbligatorio." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Non autenticato." },
      { status: 401 },
    );
  }

  const actor = await getCurrentMemberWithRoles(supabase);
  if (!actor || !isFrontDesk(actor.roles)) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato." },
      { status: 403 },
    );
  }

  const profile = await classifyMemberForCourseEnrollment(supabase, memberId);
  if (!profile) {
    return NextResponse.json(
      { success: false, message: "Anagrafica non trovata." },
      { status: 404 },
    );
  }

  return NextResponse.json({ success: true, profile });
}