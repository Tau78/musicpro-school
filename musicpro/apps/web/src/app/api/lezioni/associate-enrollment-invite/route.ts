import { NextResponse } from "next/server";
import {
  getCurrentMemberWithRoles,
  getTeacherProfile,
  type Database,
} from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { isFrontDesk } from "@/lib/admin/roles";
import { invitaNuovoAssociatoIscrizione } from "@/lib/iscrizione/enrollment-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type AuthClient = SupabaseClient<Database>;

interface Body {
  nome?: string;
  cognome?: string;
  email?: string;
}

async function resolveAuth(request: Request): Promise<{
  member: Awaited<ReturnType<typeof getCurrentMemberWithRoles>>;
  supabase: AuthClient | null;
  status: 200 | 401 | 403;
}> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey || !token) {
      return { member: null, supabase: null, status: 401 };
    }
    const supabase = createSupabaseClient<Database>(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser(token);
    if (!user) {
      return { member: null, supabase: null, status: 401 };
    }
    const member = await getCurrentMemberWithRoles(supabase);
    return {
      member,
      supabase,
      status: member ? 200 : 403,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { member: null, supabase: null, status: 401 };
  }
  const member = await getCurrentMemberWithRoles(supabase);
  return {
    member,
    supabase,
    status: member ? 200 : 403,
  };
}

async function canInviteForLessons(
  supabase: AuthClient,
  member: NonNullable<Awaited<ReturnType<typeof getCurrentMemberWithRoles>>>,
) {
  if (isFrontDesk(member.roles)) return true;
  if (!member.roles.includes(MemberRole.Docente)) return false;

  const profile = await getTeacherProfile(supabase, member.id);
  return Boolean(profile?.canCreateCourses);
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json(
      { success: false, message: "Body JSON non valido." },
      { status: 400 },
    );
  }

  const { member, supabase, status } = await resolveAuth(request);
  if (!member || !supabase) {
    return NextResponse.json(
      { success: false, message: "Non autenticato." },
      { status: status === 401 ? 401 : 403 },
    );
  }

  if (!(await canInviteForLessons(supabase, member))) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato." },
      { status: 403 },
    );
  }

  try {
    const result = await invitaNuovoAssociatoIscrizione({
      nome: body.nome || "",
      cognome: body.cognome || "",
      email: body.email || "",
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.message || "Operazione fallita." },
        { status: 400 },
      );
    }

    return NextResponse.json({
      success: true,
      link: result.link,
      emailSent: result.emailSent,
      emailError: result.emailError || null,
      memberId: result.memberId,
      memberName: result.memberName || null,
      firstName: result.firstName,
      lastName: result.lastName,
      warning: result.warning || null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Errore imprevisto.";
    console.error("[api/lezioni/associate-enrollment-invite]", err);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}