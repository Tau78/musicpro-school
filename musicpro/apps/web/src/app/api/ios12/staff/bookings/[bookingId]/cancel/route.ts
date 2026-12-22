import { NextResponse } from "next/server";

import {
  bookingCancelRefundSummaryFromResult,
  cancelBooking,
} from "@musicpro/database";

import { canManageBookings } from "@/lib/admin/roles";
import { processBookingEmail } from "@/lib/booking/process-booking-email";
import {
  ios12StaffError,
  isIos12StaffAuth,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";
import { triggerLastMinuteSyncAfterBookingRelease } from "@/lib/last-minute/trigger-sync-after-release";
import { executeNexiRoomBookingRefundRecord } from "@/lib/nexi/room-booking-refund";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ bookingId: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { bookingId } = await context.params;

  if (!bookingId) {
    return ios12StaffError("ID prenotazione mancante.", 400);
  }

  let skipPenalty = false;
  try {
    const body = (await request.json()) as { skipPenalty?: boolean };
    skipPenalty = body.skipPenalty === true;
  } catch {
    /* default */
  }

  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canManageBookings(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  const cancelResult = await cancelBooking(auth.supabase, bookingId, {
    skipPenalty,
  });

  if (!cancelResult.success) {
    return ios12StaffError(
      cancelResult.errorMessage ?? "Eliminazione non riuscita.",
      400,
    );
  }

  let stripeRefundWarning: string | null = null;
  const stripePlan = cancelResult.stripeRefund;

  if (stripePlan?.needed) {
    const service = createServiceRoleClient();
    const refundResult = await executeNexiRoomBookingRefundRecord(
      service,
      stripePlan,
    );
    if (!refundResult.success) {
      stripeRefundWarning =
        refundResult.message ??
        "Prenotazione annullata ma rimborso carta non riuscito.";
    }
  }

  triggerLastMinuteSyncAfterBookingRelease(bookingId);

  try {
    await processBookingEmail({
      bookingId,
      template: "cancelled",
      cancelRefund: bookingCancelRefundSummaryFromResult({
        ...cancelResult,
        penaltySkipped: cancelResult.penaltySkipped ?? skipPenalty,
      }),
    });
  } catch (err) {
    console.error(
      "[ios12/staff/bookings/cancel] email",
      err instanceof Error ? err.message : String(err),
    );
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (supabaseUrl && serviceKey) {
      const syncRes = await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/functions/v1/booking-calendar-sync`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ booking_id: bookingId, action: "delete" }),
        },
      );
      if (!syncRes.ok) {
        console.error(
          "[ios12/staff/bookings/cancel] calendar-sync",
          syncRes.status,
          await syncRes.text().catch(() => ""),
        );
      }
    }
  } catch (err) {
    console.error(
      "[ios12/staff/bookings/cancel] calendar-sync",
      err instanceof Error ? err.message : String(err),
    );
  }

  return NextResponse.json({
    success: true,
    bookingId: cancelResult.bookingId,
    creditsRefunded: cancelResult.creditsRefunded ?? null,
    creditsPenalty: cancelResult.creditsPenalty ?? null,
    penaltyPercent: cancelResult.penaltyPercent ?? null,
    penaltySkipped: cancelResult.penaltySkipped ?? skipPenalty,
    stripeRefundWarning,
  });
}
