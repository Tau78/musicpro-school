import { NextResponse } from "next/server";

import { markRoomBookingCashPaid } from "@musicpro/database";

import { canManageBookings } from "@/lib/admin/roles";
import { ensureGoogleSmtpEmailDeliverer } from "@/lib/email/register-google-smtp-deliverer";
import {
  ios12StaffError,
  isIos12StaffAuth,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";
import { issueAndEmailReceiptForRoomBooking } from "@/lib/lezioni/issue-receipt-copy";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ bookingId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  ensureGoogleSmtpEmailDeliverer();
  const { bookingId } = await context.params;

  if (!bookingId) {
    return ios12StaffError("ID prenotazione mancante", 400);
  }

  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canManageBookings(auth.member.roles)) {
    return ios12StaffError("Non autorizzato", 403);
  }

  const service = createServiceRoleClient();
  const marked = await markRoomBookingCashPaid(
    service,
    bookingId,
    auth.member.id,
  );

  if (!marked.success) {
    return ios12StaffError(
      marked.errorMessage ?? "Incasso non riuscito.",
      400,
    );
  }

  const receipt = await issueAndEmailReceiptForRoomBooking(
    service,
    bookingId,
    auth.member.id,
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
