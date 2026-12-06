"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { requestBookingCalendarSync } from "@/lib/calendar/sync-booking";

type BookingPaymentReturnProps = {
  bookingId?: string | null;
  /** Esito browser Nexi: annullo utente o ritorno senza conferma server */
  paymentCancelled?: boolean;
};

type PollState = "checking" | "confirmed" | "pending" | "failed" | "cancelled";

const POLL_MS = 2000;
const MAX_ATTEMPTS = 30;

export function BookingPaymentReturnNotice({
  bookingId,
  paymentCancelled = false,
}: BookingPaymentReturnProps) {
  const [state, setState] = useState<PollState>(
    paymentCancelled ? "cancelled" : "checking",
  );
  const [detail, setDetail] = useState<string | null>(
  paymentCancelled
    ? "Hai interrotto il pagamento. La prenotazione resta registrata ma non è confermata finché non saldi."
    : null,
);
  const [pollKey, setPollKey] = useState(0);
  const [retryingPay, setRetryingPay] = useState(false);
  const [retryPayError, setRetryPayError] = useState<string | null>(null);

  const pollOnce = useCallback(async (id: string): Promise<PollState> => {
    const response = await fetch(
      `/api/prenotazioni/${encodeURIComponent(id)}/payment-status`,
      { cache: "no-store" },
    );
    if (!response.ok) {
      return "pending";
    }
    const body = (await response.json()) as {
      isPaid?: boolean;
      isConfirmed?: boolean;
      paymentStatus?: string;
    };
    if (body.isPaid && body.isConfirmed) {
      return "confirmed";
    }
    if (
      body.paymentStatus === "unpaid" ||
      body.paymentStatus === "link_sent"
    ) {
      return "pending";
    }
    return "pending";
  }, []);

  useEffect(() => {
    if (paymentCancelled) {
      setState("cancelled");
      setDetail(
        "Hai interrotto il pagamento. La prenotazione resta registrata ma non è confermata finché non saldi.",
      );
    }
  }, [paymentCancelled]);

  useEffect(() => {
    const id = bookingId?.trim();
    if (!id) {
      setState("checking");
      setDetail(
        "Se hai appena pagato con carta, apri «Le mie prenotazioni» tra qualche secondo per lo stato aggiornato.",
      );
      return;
    }

    if (paymentCancelled) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const bookingIdForPoll = id;

    async function run() {
      setState("checking");
      setDetail("Stiamo verificando il pagamento con carta…");

      while (!cancelled && attempts < MAX_ATTEMPTS) {
        attempts += 1;
        const next = await pollOnce(bookingIdForPoll);
        if (cancelled) return;

        if (next === "confirmed") {
          setState("confirmed");
          setDetail(
            "Pagamento registrato. Prenotazione confermata — controlla anche l’email di riepilogo.",
          );
          try {
            sessionStorage.removeItem("mp_pending_booking_payment");
          } catch {
            /* ignore */
          }
          void requestBookingCalendarSync(bookingIdForPoll, "upsert");
          return;
        }

        setState("checking");
        setDetail(
          attempts < 4
            ? "Stiamo verificando il pagamento con carta…"
            : "Pagamento in elaborazione: di solito bastano pochi secondi.",
        );

        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }

      if (!cancelled) {
        setState("failed");
        setDetail(
          "Il pagamento non risulta ancora registrato. Se la carta è stata addebitata, attendi un minuto e usa «Verifica di nuovo». Altrimenti riprova il pagamento.",
        );
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [bookingId, paymentCancelled, pollKey, pollOnce]);

  async function handleRetryPayment() {
    const id = bookingId?.trim();
    if (!id || retryingPay) return;

    setRetryingPay(true);
    setRetryPayError(null);

    try {
      const response = await fetch(
        `/api/prenotazioni/${encodeURIComponent(id)}/payment`,
        { method: "POST", credentials: "same-origin" },
      );
      const body = (await response.json()) as {
        success?: boolean;
        url?: string;
        message?: string;
      };
      if (body.success && body.url) {
        try {
          sessionStorage.setItem("mp_pending_booking_payment", id);
        } catch {
          /* ignore */
        }
        window.location.href = body.url;
        return;
      }
      setRetryPayError(
        body.message ?? "Impossibile avviare un nuovo pagamento. Riprova.",
      );
    } catch {
      setRetryPayError("Errore di rete. Riprova tra poco.");
    } finally {
      setRetryingPay(false);
    }
  }

  const boxClass =
    state === "confirmed"
      ? "border-green-200 bg-green-50 text-green-900"
      : state === "failed" || state === "cancelled"
        ? "border-red-200 bg-red-50 text-red-900"
        : "border-amber-200 bg-amber-50 text-amber-950";

  const title =
    state === "confirmed"
      ? "Prenotazione confermata"
      : state === "cancelled"
        ? "Pagamento non completato"
        : state === "failed"
          ? "Pagamento non registrato"
          : state === "pending"
            ? "Pagamento in verifica"
            : "Verifica pagamento in corso";

  const showRetry =
    bookingId?.trim() &&
    (state === "failed" || state === "cancelled" || state === "pending");

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-lg border px-4 py-3 text-sm ${boxClass}`}
    >
      <p className="font-semibold">{title}</p>
      {state === "checking" ? (
        <p className="mt-2 flex items-center gap-2 text-[13px] leading-snug opacity-95">
          <span
            className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
            aria-hidden
          />
          {detail ?? "Attendere…"}
        </p>
      ) : detail ? (
        <p className="mt-1 text-[13px] leading-snug opacity-95">{detail}</p>
      ) : null}
      {retryPayError ? (
        <p className="mt-2 text-[13px] font-medium text-red-800">{retryPayError}</p>
      ) : null}
      <div className="mt-3 flex min-w-0 max-w-full flex-wrap gap-2">
        {state === "confirmed" ? (
          <Link
            href="/prenotazioni/mie"
            className="inline-flex rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand)]/90"
          >
            Le mie prenotazioni
          </Link>
        ) : (
          <>
            {showRetry ? (
              <button
                type="button"
                disabled={retryingPay}
                onClick={() => void handleRetryPayment()}
                className="inline-flex rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
              >
                {retryingPay ? "Apertura pagamento…" : "Riprova pagamento"}
              </button>
            ) : null}
            <button
              type="button"
              className="inline-flex rounded-lg border border-current/25 bg-white/60 px-3 py-1.5 text-xs font-semibold hover:bg-white"
              onClick={() => {
                setPollKey((k) => k + 1);
                setState("checking");
                setDetail("Stiamo verificando il pagamento con carta…");
              }}
            >
              Verifica di nuovo
            </button>
            <Link
              href="/prenotazioni/mie"
              className="inline-flex rounded-lg border border-current/25 bg-white/60 px-3 py-1.5 text-xs font-semibold hover:bg-white"
            >
              Le mie prenotazioni
            </Link>
          </>
        )}
      </div>
    </div>
  );
}