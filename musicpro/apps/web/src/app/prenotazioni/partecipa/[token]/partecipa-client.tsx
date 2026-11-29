"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  type BookingParticipantLanding,
  bookingParticipantNeedsPayment,
  bookingParticipantStatusLabel,
  describeBookingParticipantSummary,
  requestBookingParticipantPaymentUrl,
} from "@musicpro/database";
import { mapUserFacingError } from "@musicpro/shared";

export function PartecipaClient({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [participant, setParticipant] =
    useState<BookingParticipantLanding | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [payMessage, setPayMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    void fetch(
      `/api/prenotazioni/participants/${encodeURIComponent(token)}`,
      { credentials: "same-origin" },
    )
      .then(async (resp) => {
        const data = (await resp.json()) as {
          success?: boolean;
          message?: string;
          participant?: BookingParticipantLanding;
        };
        if (cancelled) return;
        if (!resp.ok || !data.success || !data.participant) {
          setParticipant(null);
          setError(
            mapUserFacingError(
              data.message ?? "",
              "Impossibile caricare l’invito.",
            ),
          );
          return;
        }
        setParticipant(data.participant);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Impossibile caricare l’invito.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handlePay() {
    if (paying || !participant) return;
    setPaying(true);
    setPayMessage(null);
    setError(null);

    const result = await requestBookingParticipantPaymentUrl(token);

    setPaying(false);

    if (!result.success || !result.url) {
      setPayMessage(
        mapUserFacingError(
          result.message ?? "",
          "Il pagamento con carta sarà attivo a breve.",
        ),
      );
      return;
    }

    window.location.href = result.url;
  }

  const summary = participant
    ? describeBookingParticipantSummary(participant)
    : null;
  const needsPay = participant
    ? bookingParticipantNeedsPayment(participant)
    : false;

  return (
    <main className="min-h-screen bg-neutral-50">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex min-w-0 max-w-lg items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[var(--brand-accent)]">
              Musica di Insieme
            </p>
            <h1 className="truncate text-lg font-semibold text-[var(--brand)]">
              La tua quota sala
            </h1>
          </div>
          <Link
            href="/dashboard"
            className="shrink-0 text-sm text-[var(--brand)] underline"
          >
            Dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto min-w-0 max-w-lg px-4 py-6 sm:px-6">
        {loading ? (
          <p className="text-sm text-neutral-500">Caricamento…</p>
        ) : error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        ) : participant && summary ? (
          <div className="min-w-0 space-y-4">
            <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
              <p className="text-sm text-neutral-600">
                Ciao{" "}
                <span className="font-medium text-neutral-900">
                  {participant.firstName} {participant.lastName}
                </span>
                , ecco il riepilogo della sessione.
              </p>

              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1">
                  <dt className="text-neutral-500">Quando</dt>
                  <dd className="min-w-0 text-right font-medium text-neutral-900">
                    {summary.when}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1">
                  <dt className="text-neutral-500">Sala</dt>
                  <dd className="font-medium text-neutral-900">
                    {summary.roomLabel}
                  </dd>
                </div>
                {participant.booking.hostName ? (
                  <div className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1">
                    <dt className="text-neutral-500">Docente</dt>
                    <dd className="font-medium text-neutral-900">
                      {participant.booking.hostName}
                    </dd>
                  </div>
                ) : null}
                <div className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1 border-t border-neutral-100 pt-2">
                  <dt className="text-neutral-500">La tua quota</dt>
                  <dd className="text-base font-semibold text-[var(--brand)]">
                    {summary.amountLabel}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1">
                  <dt className="text-neutral-500">Stato</dt>
                  <dd className="font-medium text-neutral-900">
                    {bookingParticipantStatusLabel(participant.status)}
                  </dd>
                </div>
              </dl>
            </div>

            {needsPay ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={paying}
                  onClick={() => void handlePay()}
                  className="btn-brand block w-full max-w-full rounded-lg bg-[var(--brand)] px-4 py-3 text-center text-sm font-semibold text-white disabled:opacity-60"
                >
                  {paying ? "Avvio pagamento…" : "Paga la tua quota"}
                </button>
                <p className="text-xs text-neutral-500">
                  Pagamento sicuro con carta (Nexi). Il docente titolare non è
                  addebitato: ogni partecipante versa la propria quota.
                </p>
              </div>
            ) : (
              <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">
                Non c’è nulla da pagare per questo invito.
              </p>
            )}

            {payMessage ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {payMessage}
              </p>
            ) : null}

            <p className="text-xs text-neutral-500">
              La quota associativa eventuale resta sul flusso inviti companion,
              separata da questo importo sala.
            </p>
          </div>
        ) : null}
      </div>
    </main>
  );
}