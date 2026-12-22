import { normalizePendingHoldHours } from "@musicpro/database";

const REMINDER_WINDOW_MS = 60 * 60_000;

export type UnpaidHoldBookingSnapshot = {
  status: string;
  payment_status: string | null;
  credits_held?: number | null;
  source?: string | null;
  created_at?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: string | null;
};

/** Pagata / confermata / crediti in hold: fuori dal flusso sollecito + annullo unpaid. */
export function bookingLooksPaidForUnpaidHold(booking: {
  status: string;
  payment_status: string | null;
  credits_held?: number | null;
}): boolean {
  if (booking.payment_status === "paid") return true;
  if (booking.status === "confirmed") return true;
  if ((booking.credits_held ?? 0) > 0) return true;
  return false;
}

export function isUnpaidPendingHoldBooking(booking: {
  status: string;
  payment_status: string | null;
  credits_held?: number | null;
}): boolean {
  if (bookingLooksPaidForUnpaidHold(booking)) return false;
  return (
    booking.status === "pending" &&
    (booking.payment_status === "unpaid" ||
      booking.payment_status === "link_sent") &&
    (booking.credits_held ?? 0) === 0
  );
}

export function isUnpaidCancelledHoldBooking(booking: {
  status: string;
  payment_status: string | null;
  credits_held?: number | null;
}): boolean {
  if (bookingLooksPaidForUnpaidHold(booking)) return false;
  return (
    booking.status === "cancelled" &&
    (booking.payment_status === "unpaid" ||
      booking.payment_status === "link_sent") &&
    (booking.credits_held ?? 0) === 0
  );
}

/** True se manca al massimo 1 ora alla scadenza del hold e il pending non è ancora scaduto. */
export function isPendingPaymentReminderDue(input: {
  pendingBlocksSlot: boolean;
  createdAtIso: string;
  holdHours: number;
  nowMs: number;
}): boolean {
  if (!input.pendingBlocksSlot) return false;
  const createdMs = new Date(input.createdAtIso).getTime();
  if (!Number.isFinite(createdMs)) return false;
  const holdHours = normalizePendingHoldHours(input.holdHours);
  const expiresAtMs = createdMs + holdHours * 3_600_000;
  if (!(expiresAtMs > input.nowMs)) return false;
  return expiresAtMs - input.nowMs <= REMINDER_WINDOW_MS;
}

export function isUnpaidHoldEligible(
  booking: UnpaidHoldBookingSnapshot,
): boolean {
  if (booking.source === "lesson") return false;
  return isUnpaidPendingHoldBooking(booking);
}

/**
 * Annullamento da scadenza hold: cancelled, unpaid, cancelled_by vuoto
 * (release di sistema) e cancelled_at dopo created_at + hold.
 * Annulli socio/staff impostano cancelled_by e restano fuori.
 */
export function isUnpaidExpiryCancelEmailDue(input: {
  booking: UnpaidHoldBookingSnapshot;
  holdHours: number;
}): boolean {
  if (input.booking.source === "lesson") return false;
  if (input.booking.cancelled_by) return false;
  if (!isUnpaidCancelledHoldBooking(input.booking)) return false;
  const createdMs = new Date(input.booking.created_at ?? "").getTime();
  const cancelledMs = new Date(input.booking.cancelled_at ?? "").getTime();
  if (!Number.isFinite(createdMs) || !Number.isFinite(cancelledMs)) return false;
  const holdHours = normalizePendingHoldHours(input.holdHours);
  return cancelledMs + 60_000 >= createdMs + holdHours * 3_600_000;
}
