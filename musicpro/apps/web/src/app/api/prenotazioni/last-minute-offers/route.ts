import { NextResponse } from "next/server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { loadLastMinuteQuickPicks } from "@/lib/booking/load-last-minute-quick-picks";
import { syncLastMinuteSupplyForOffersIfStale } from "@/lib/last-minute/sync-last-minute-offers-supply";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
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
    return NextResponse.json({ offers: [] });
  }

  try {
    void syncLastMinuteSupplyForOffersIfStale(createServiceRoleClient()).catch(
      (syncErr) => {
        const syncMessage =
          syncErr instanceof Error ? syncErr.message : String(syncErr);
        console.warn(
          "[last-minute-offers] supply sync:",
          syncMessage.slice(0, 200),
        );
      },
    );

    const result = await loadLastMinuteQuickPicks(supabase, memberRow.id);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Impossibile caricare le offerte last minute.";
    return NextResponse.json({ message }, { status: 500 });
  }
}