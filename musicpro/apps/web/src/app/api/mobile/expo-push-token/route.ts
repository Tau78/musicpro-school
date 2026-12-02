import { NextRequest, NextResponse } from "next/server";

import {
  getCurrentMemberWithRoles,
  upsertMemberExpoPushToken,
} from "@musicpro/database";

import { getApiAuthSupabase } from "@/lib/supabase/api-auth";

export const dynamic = "force-dynamic";

interface Body {
  expoPushToken?: string;
  platform?: string;
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await getApiAuthSupabase(request);
    if (!supabase || !user) {
      return NextResponse.json(
        { success: false, message: "Devi effettuare l'accesso." },
        { status: 401 },
      );
    }

    const member = await getCurrentMemberWithRoles(supabase);
    if (!member) {
      return NextResponse.json(
        { success: false, message: "Profilo associato non collegato." },
        { status: 403 },
      );
    }

    let body: Body;
    try {
      body = (await request.json()) as Body;
    } catch {
      return NextResponse.json(
        { success: false, message: "Richiesta non valida." },
        { status: 400 },
      );
    }

    const expoPushToken = String(body.expoPushToken ?? "").trim();
    if (!expoPushToken) {
      return NextResponse.json(
        { success: false, message: "Token push mancante." },
        { status: 400 },
      );
    }

    await upsertMemberExpoPushToken(supabase, {
      memberId: member.id,
      expoPushToken,
      platform: body.platform,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error ? err.message : "Impossibile registrare il token.",
      },
      { status: 500 },
    );
  }
}