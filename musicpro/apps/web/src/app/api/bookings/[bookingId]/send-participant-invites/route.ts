import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getCurrentMemberWithRoles, type Database } from "@musicpro/database";

import { processParticipantInviteEmailsForBooking } from "@/lib/booking/process-participant-invite-email";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ bookingId: string }>;
};

async function getRequestClient(request: Request): Promise<{
  supabase: SupabaseClient<Database> | null;
  userId: string | null;
  viaBearer: boolean;
}> {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !anonKey || !token) {
      return { supabase: null, userId: null, viaBearer: true };
    }

    const supabase = createSupabaseClient<Database>(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser(token);

    return { supabase, userId: user?.id ?? null, viaBearer: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { supabase, userId: user?.id ?? null, viaBearer: false };
}

export async function POST(request: Request, context: RouteContext) {
  const { bookingId } = await context.params;

  if (!bookingId) {
    return NextResponse.json({ success: false, message: "ID mancante" }, { status: 400 });
  }

  let force = false;
  let participantIds: string[] | undefined;

  try {
    const body = (await request.json()) as {
      force?: boolean;
      participant_ids?: string[];
    };
    if (body.force === true) force = true;
    if (Array.isArray(body.participant_ids)) {
      participantIds = body.participant_ids.filter((id) => typeof id === "string");
    }
  } catch {
    // defaults
  }

  const { supabase, userId, viaBearer } = await getRequestClient(request);

  if (!supabase || !userId) {
    return NextResponse.json({ success: false, message: "Non autenticato" }, { status: 401 });
  }

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .select("id, member_id, booking_kind")
    .eq("id", bookingId)
    .maybeSingle();

  if (bookingError || !booking) {
    return NextResponse.json(
      { success: false, message: "Prenotazione non trovata" },
      { status: 404 },
    );
  }

  if (booking.booking_kind !== "musica_insieme") {
    return NextResponse.json(
      { success: false, message: "Tipo prenotazione non valido" },
      { status: 400 },
    );
  }

  let memberId: string | null = null;
  let isStaff = false;

  if (viaBearer) {
    const { data: memberRow } = await supabase
      .from("members")
      .select("id")
      .eq("user_id", userId)
      .eq("is_active", true)
      .maybeSingle();
    memberId = memberRow?.id ?? null;
    if (memberId) {
      const { data: roleRows } = await supabase
        .from("member_roles")
        .select("role")
        .eq("member_id", memberId)
        .is("revoked_at", null);
      isStaff = (roleRows ?? []).some(
        (row) =>
          row.role === "admin" ||
          row.role === "segreteria" ||
          row.role === "collaboratore",
      );
    }
  } else {
    const currentMember = await getCurrentMemberWithRoles(supabase);
    memberId = currentMember?.id ?? null;
    isStaff = Boolean(
      currentMember?.roles.some(
        (r) => r === "admin" || r === "segreteria" || r === "collaboratore",
      ),
    );
  }

  const isHost = memberId === booking.member_id;
  if (!isHost && !isStaff) {
    return NextResponse.json({ success: false, message: "Non autorizzato" }, { status: 403 });
  }

  try {
    const result = await processParticipantInviteEmailsForBooking({
      bookingId,
      force,
      participantIds,
    });
    const status = result.success === false && result.sent === 0 ? 500 : 200;
    const devMode = result.results.some((row) => row.dev_mode);
    return NextResponse.json(
      {
        success: result.success,
        sent: result.sent,
        skipped: result.skipped,
        failed: result.failed,
        message: result.message,
        dev_mode: devMode,
      },
      { status },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[bookings/send-participant-invites]", message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}