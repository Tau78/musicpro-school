import { NextResponse } from "next/server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getMemberBookingMemoryHints } from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";

async function getAuthenticatedClient(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !anonKey || !token) {
      return { supabase: null, user: null };
    }

    const supabase = createSupabaseClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser(token);

    return { supabase, user };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { supabase, user };
}

export async function GET(request: Request) {
  const { supabase, user } = await getAuthenticatedClient(request);

  if (!supabase || !user) {
    return NextResponse.json({ message: "Non autenticato." }, { status: 401 });
  }

  const { data: memberRow } = await supabase
    .from("members")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!memberRow?.id) {
    return NextResponse.json({ rooms: [] });
  }

  try {
    const rooms = await getMemberBookingMemoryHints(supabase, memberRow.id);
    return NextResponse.json(
      { rooms },
      {
        headers: {
          "Cache-Control": "private, max-age=60",
        },
      },
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Impossibile caricare le abitudini di prenotazione.";
    return NextResponse.json({ message }, { status: 500 });
  }
}