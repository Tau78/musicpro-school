import { NextResponse } from "next/server";

import { createBand, getCurrentMemberWithRoles } from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

const MIN_MEMBERS = 2;

export async function POST(request: Request) {
  const supabase = await createClient();
  const current = await getCurrentMemberWithRoles(supabase);
  if (!current) {
    return NextResponse.json(
      { success: false, message: "Non autenticato." },
      { status: 401 },
    );
  }

  const service = createServiceRoleClient();

  let body: { name?: string; memberIds?: string[]; bookingId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { success: false, message: "Body JSON non valido." },
      { status: 400 },
    );
  }

  const name = String(body.name ?? "").trim();
  const bookingId = String(body.bookingId ?? "").trim();
  const rawIds = Array.isArray(body.memberIds) ? body.memberIds : [];
  const uniqueIds = [...new Set(rawIds.filter((id) => typeof id === "string" && id))];

  if (!bookingId) {
    return NextResponse.json(
      {
        success: false,
        message: "Manca il riferimento alla prenotazione per salvare la Band.",
      },
      { status: 400 },
    );
  }

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .select("id")
    .eq("id", bookingId)
    .eq("member_id", current.id)
    .maybeSingle();

  if (bookingError || !booking) {
    return NextResponse.json(
      { success: false, message: "Prenotazione non trovata." },
      { status: 400 },
    );
  }

  const service = createServiceRoleClient();

  const { data: inviteRows, error: inviteError } = await service
    .from("booking_companion_invites")
    .select("matched_member_id")
    .eq("booking_id", bookingId)
    .eq("invited_by_member_id", current.id);

  if (inviteError) {
    return NextResponse.json(
      { success: false, message: inviteError.message },
      { status: 500 },
    );
  }

  const allowedIds = new Set(
    (inviteRows ?? [])
      .map((row) => row.matched_member_id)
      .filter((id): id is string => Boolean(id)),
  );
  allowedIds.add(current.id);

  for (const id of uniqueIds) {
    if (id === current.id) continue;
    if (!allowedIds.has(id)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Puoi salvare in Band solo gli associati dichiarati su questa prenotazione.",
        },
        { status: 400 },
      );
    }
  }

  if (name.length < 2) {
    return NextResponse.json(
      { success: false, message: "Inserisci un nome per la band." },
      { status: 400 },
    );
  }

  const memberSet = new Set<string>([current.id, ...uniqueIds]);
  if (memberSet.size < MIN_MEMBERS) {
    return NextResponse.json(
      {
        success: false,
        message: "Servono almeno due persone per salvare una Band.",
      },
      { status: 400 },
    );
  }

  for (const memberId of memberSet) {
    const { data: quotaOk, error } = await service.rpc("member_quota_ok", {
      p_member_id: memberId,
    });
    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 },
      );
    }
    if (quotaOk !== true) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Tutti i membri devono avere la quota associativa in regola.",
        },
        { status: 400 },
      );
    }
  }

  const created = await createBand(supabase, name);
  if (!created.success || !created.bandId) {
    return NextResponse.json(
      { success: false, message: created.errorMessage ?? "Band non creata." },
      { status: 400 },
    );
  }

  const bandId = created.bandId;
  const others = [...memberSet].filter((id) => id !== current.id);

  for (const memberId of others) {
    const { error } = await supabase.from("band_members").insert({
      band_id: bandId,
      member_id: memberId,
      status: "active",
      role: "member",
      joined_at: new Date().toISOString(),
    });
    if (error) {
      await service.from("bands").delete().eq("id", bandId);
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 400 },
      );
    }
  }

  return NextResponse.json({ success: true, bandId });
}