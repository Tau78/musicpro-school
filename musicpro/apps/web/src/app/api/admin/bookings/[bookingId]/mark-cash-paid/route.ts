import { NextRequest, NextResponse } from "next/server";

import {
  getCurrentMemberWithRoles,
  markRoomBookingCashPaid,
} from "@musicpro/database";

import { canManageBookings } from "@/lib/admin/roles";
import { ensureGoogleSmtpEmailDeliverer } from "@/lib/email/register-google-smtp-deliverer";
import { issueAndEmailReceiptForRoomBooking } from "@/lib/lezioni/issue-receipt-copy";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ bookingId: string }>;
};

export async function POST(_request: NextRequest, context: RouteContext) {
  ensureGoogleSmtpEmailDeliverer();
  const { bookingId } = await context.params;

  if (!bookingId) {
    return NextResponse.json(
      { success: false, message: "ID prenotazione mancante" },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { success: false, message: "Non autenticato" },
      { status: 401 },
    );
  }

  const currentMember = await getCurrentMemberWithRoles(supabase);
  if (!currentMember || !canManageBookings(currentMember.roles)) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato" },
      { status: 403 },
    );
  }

  const service = createServiceRoleClient();
  const marked = await markRoomBookingCashPaid(
    service,
    bookingId,
    currentMember.id,
  );

  if (!marked.success) {
    return NextResponse.json(
      { success: false, message: marked.errorMessage ?? "Incasso non riuscito." },
      { status: 400 },
    );
  }

  const receipt = await issueAndEmailReceiptForRoomBooking(
    service,
    bookingId,
    currentMember.id,
  );

  return NextResponse.json({
    success: true,
    alreadyPaid: marked.alreadyPaid === true,
    receiptIssued: receipt.success === true,
    receiptId: receipt.id ?? null,
    receiptEmailed: receipt.success === true,
    receiptMessage: receipt.success
      ? null
      : (receipt.errorMessage ?? "Ricevuta non emessa/inviata."),
  });
}
