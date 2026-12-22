"use client";

import { useState } from "react";

import { requestRoomBookingPaymentUrl } from "@musicpro/database";
import { mapUserFacingError } from "@musicpro/shared";

type UnpaidBookingHomeCardProps = {
  bookingId: string;
  roomName: string;
  whenLabel: string;
};

export function UnpaidBookingHomeCard({
  bookingId,
  roomName,
  whenLabel,
}: UnpaidBookingHomeCardProps) {
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay() {
    if (paying) return;

    setPaying(true);
    setError(null);
    let redirecting = false;

    try {
      const result = await requestRoomBookingPaymentUrl(bookingId);

      if (!result.success || !result.url) {
        setError(
          mapUserFacingError(
            result.message ?? "",
            "Impossibile avviare il pagamento.",
          ),
        );
        return;
      }

      try {
        sessionStorage.setItem("mp_pending_booking_payment", bookingId);
      } catch {
        /* ignore */
      }
      redirecting = true;
      window.location.href = result.url;
    } catch (err) {
      setError(
        mapUserFacingError(
          err instanceof Error ? err.message : "",
          "Impossibile avviare il pagamento.",
        ),
      );
    } finally {
      if (!redirecting) setPaying(false);
    }
  }

  return (
    <section className="unpaid-booking-pulse glass-card min-w-0 max-w-full overflow-hidden p-0">
      <div className="border-b border-amber-200/80 bg-gradient-to-br from-amber-100/80 to-transparent px-5 py-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-900">
          Pagamento da completare
        </p>
      </div>
      <button
        type="button"
        disabled={paying}
        onClick={() => void handlePay()}
        className="flex w-full min-w-0 max-w-full items-start justify-between gap-4 px-5 py-5 text-left transition hover:bg-amber-50/80 disabled:opacity-70"
      >
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-semibold text-[var(--brand)]">
            {roomName}
          </p>
          <p className="mt-1 text-sm text-neutral-600">{whenLabel}</p>
          <p className="mt-1 text-sm font-medium text-[var(--brand)]">
            {paying ? "Reindirizzamento…" : "Tocca per pagare"}
          </p>
          {error ? (
            <p className="mt-1 text-xs text-red-700">{error}</p>
          ) : null}
        </div>
        <div
          aria-hidden
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-200/70 text-2xl"
        >
          📅
        </div>
      </button>
    </section>
  );
}
