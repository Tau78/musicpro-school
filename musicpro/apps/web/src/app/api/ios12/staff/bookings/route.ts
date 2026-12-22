import { NextResponse } from "next/server";

import { createBooking, todayInRome } from "@musicpro/database";

import { canManageBookings } from "@/lib/admin/roles";
import {
  ios12StaffError,
  isIos12StaffAuth,
  isIsoDate,
  listStaffDayBookings,
  mapStaffBooking,
  requireIos12Staff,
} from "@/lib/ios12-staff-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireIos12Staff(request);
  if (!isIos12StaffAuth(auth)) return auth;
  if (!canManageBookings(auth.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }

  const url = new URL(request.url);
  const date = (url.searchParams.get("date") || todayInRome()).trim();
  if (!isIsoDate(date)) {
    return ios12StaffError("Data non valida.", 400);
  }

  try {
    const items = await listStaffDayBookings(auth.supabase, date);
    return NextResponse.json({
      date,
      items: items.map(mapStaffBooking),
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

  let body: {
    roomId?: string;
    memberId?: string;
    startAt?: string;
    endAt?: string;
    notes?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return ios12StaffError("Richiesta non valida.", 400);
  }

  const roomId = String(body.roomId || "").trim();
  const memberId = String(body.memberId || "").trim();
  const startAt = String(body.startAt || "").trim();
  const endAt = String(body.endAt || "").trim();
  if (!roomId || !memberId || !startAt || !endAt) {
    return ios12StaffError("Sala, associato e orario sono obbligatori.", 400);
  }

  const result = await createBooking(auth.supabase, {
    roomId,
    memberId,
    startAt,
    endAt,
    notes: body.notes,
  });

  if (!result.success) {
    return ios12StaffError(
      result.errorMessage ?? "Creazione non riuscita.",
      400,
    );
  }

  return NextResponse.json({
    success: true,
    bookingId: result.bookingId,
    status: result.status,
    totalPriceEur: result.totalPriceEur ?? null,
    durationMinutes: result.durationMinutes ?? null,
    requiresApproval: result.requiresApproval === true,
    requiresPayment: result.requiresPayment === true,
  });
}
