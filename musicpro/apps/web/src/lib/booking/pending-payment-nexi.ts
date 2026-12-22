import type { SupabaseClient } from "@supabase/supabase-js";

const RECENT_CHECKOUT_MS = 30 * 60_000;

type ServiceClient = SupabaseClient;

type RoomPaymentRow = {
  status: string;
  updated_at: string | null;
};

async function loadRoomBookingPayments(
  service: ServiceClient,
  bookingId: string,
): Promise<RoomPaymentRow[]> {
  const { data, error } = await service
    .from("nexi_payment_orders")
    .select("status, updated_at")
    .eq("booking_id", bookingId)
    .eq("flow", "room_booking")
    .in("status", ["paid", "pending"]);

  if (error) {
    throw new Error(`Pagamento Nexi: ${error.message}`);
  }
  return (data ?? []) as RoomPaymentRow[];
}

/** Ordine sala già paid: la prenotazione non è più "non pagata". */
export async function roomBookingHasPaidNexiOrder(
  service: ServiceClient,
  bookingId: string,
): Promise<boolean> {
  const rows = await loadRoomBookingPayments(service, bookingId);
  return rows.some((row) => row.status === "paid");
}

/**
 * Paid, oppure checkout pending aggiornato da meno di 30 minuti.
 * In quel caso non si annulla e non si manda l'email di mancanza pagamento.
 */
export async function roomBookingPaymentBlocksUnpaidRelease(
  service: ServiceClient,
  bookingId: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const rows = await loadRoomBookingPayments(service, bookingId);
  return rows.some((row) => {
    if (row.status === "paid") return true;
    if (row.status !== "pending" || !row.updated_at) return false;
    const updatedMs = new Date(row.updated_at).getTime();
    return Number.isFinite(updatedMs) && nowMs - updatedMs < RECENT_CHECKOUT_MS;
  });
}
