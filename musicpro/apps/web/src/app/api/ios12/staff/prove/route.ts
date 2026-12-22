import { NextResponse } from "next/server";

import {
  listAdminBookings,
  reviewBooking,
  syncBookingCalendarBestEffort,
} from "@musicpro/database";

import { canManageBookings } from "@/lib/admin/roles";
import { processBookingEmail } from "@/lib/booking/process-booking-email";
import {
  ios12StaffError,
  isIos12StaffAuth,
  mapStaffBooking,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";
import { triggerLastMinuteSyncAfterBookingConfirm } from "@/lib/last-minute/trigger-sync-after-confirm";

export const dynamic = "force-dynamic";

const PROVE_FILTERS = new Set(["pending_approval", "upcoming"]);

export async function GET(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canManageBookings(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  const url = new URL(request.url);
  const filterRaw = (url.searchParams.get("filter") || "pending_approval").trim();
  if (!PROVE_FILTERS.has(filterRaw)) {
    return ios12StaffError("Filtro non valido.", 400);
  }
  const filter = filterRaw as "pending_approval" | "upcoming";

  try {
    const result = await listAdminBookings(auth.supabase, filter);
    return NextResponse.json({
      filter,
      items: result.items.map(mapStaffBooking),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return ios12StaffError(message, 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canManageBookings(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  let body: { bookingId?: string; action?: string; notes?: string };
  try {
    body = (await request.json()) as {
      bookingId?: string;
      action?: string;
      notes?: string;
    };
  } catch {
    return ios12StaffError("Richiesta non valida.", 400);
  }

  const bookingId = String(body.bookingId || "").trim();
  const action = body.action === "reject" ? "reject" : body.action === "approve" ? "approve" : null;
  if (!bookingId || !action) {
    return ios12StaffError("Prenotazione o azione mancante.", 400);
  }

  const result = await reviewBooking(
    auth.supabase,
    bookingId,
    action,
    body.notes,
  );

  if (!result.success) {
    return ios12StaffError(
      result.errorMessage ?? "Operazione non riuscita.",
      400,
    );
  }

  if (action === "approve" && result.status === "confirmed") {
    try {
      await syncBookingCalendarBestEffort(bookingId, "upsert");
    } catch (err) {
      console.error(
        "[ios12/staff/prove] calendar-sync",
        err instanceof Error ? err.message : String(err),
      );
    }
    try {
      await processBookingEmail({ bookingId, template: "confirm" });
    } catch (err) {
      console.error(
        "[ios12/staff/prove] email",
        err instanceof Error ? err.message : String(err),
      );
    }
    triggerLastMinuteSyncAfterBookingConfirm(bookingId);
  }

  return NextResponse.json({
    success: true,
    bookingId: result.bookingId,
    status: result.status,
    action: result.action,
  });
}
