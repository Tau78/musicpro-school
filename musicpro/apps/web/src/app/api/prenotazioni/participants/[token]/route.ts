import { NextResponse } from "next/server";

import {
  getBookingParticipantByInviteToken,
  getCurrentMemberWithRoles,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const supabase = await createClient();
  const current = await getCurrentMemberWithRoles(supabase);
  if (!current) {
    return NextResponse.json(
      { success: false, message: "Non autenticato." },
      { status: 401 },
    );
  }

  const { token } = await context.params;
  const trimmed = token?.trim() ?? "";
  if (!trimmed) {
    return NextResponse.json(
      { success: false, message: "Token invito mancante." },
      { status: 400 },
    );
  }

  const service = createServiceRoleClient();
  const participant = await getBookingParticipantByInviteToken(service, trimmed);

  if (!participant) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Invito non trovato o non ancora disponibile (migrazione booking_participants).",
      },
      { status: 404 },
    );
  }

  const memberEmail = current.email?.trim().toLowerCase() ?? "";
  const emailMatches =
    memberEmail.length > 0 &&
    participant.email.trim().toLowerCase() === memberEmail;
  const memberMatches =
    participant.memberId != null && participant.memberId === current.id;

  if (!emailMatches && !memberMatches) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Questo invito è intestato a un altro associato. Accedi con l’account corretto.",
      },
      { status: 403 },
    );
  }

  return NextResponse.json({
    success: true,
    participant,
  });
}