"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  type BookingSettings,
  type BookingWithRoom,
  type CancelBookingResult,
  type MemberCreditBalance,
  bookingNeedsPayment,
  bookingStatusLabel,
  cancelBooking,
  canCancelBooking,
  canModifyBooking,
  creditsForBookingPrice,
  formatBookingDateTime,
  formatCreditsCount,
  formatEuro,
  getBookingSettings,
  getCurrentMember,
  getMemberCreditBalance,
  listMyBookings,
  requestBookingCreditsPayment,
  requestRoomBookingPaymentUrl,
} from "@musicpro/database";
import { mapUserFacingError } from "@musicpro/shared";

import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { SiteHeader } from "@/components/layout/site-header";
import { BookingPaymentReturnNotice } from "@/components/prenotazioni/booking-payment-return";
import { BookingModifyPanel } from "@/components/prenotazioni/booking-modify-panel";
import { BookingExtrasEditPanel } from "@/components/prenotazioni/booking-extras-edit-panel";
import { createClient } from "@/lib/supabase/client";
import { requestBookingCalendarSync } from "@/lib/calendar/sync-booking";
import { requestLastMinuteSyncAfterRelease } from "@/lib/booking/request-lm-sync-after-confirm";
import { requestBookingConfirmationEmail } from "@/lib/booking/send-confirmation-email";

type BookingTab = "upcoming" | "past";

export default function MiePrenotazioniPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-neutral-500">Caricamento…</p>}>
      <MiePrenotazioniContent />
    </Suspense>
  );
}

function buildCancelSuccessMessage(result: CancelBookingResult): string {
  const parts = ["Prenotazione annullata."];

  if (result.creditsPenalty != null && result.creditsPenalty > 0) {
    let penaltyMsg = `Penale applicata: ${formatCreditsCount(result.creditsPenalty)}`;
    if (result.penaltyPercent != null) {
      penaltyMsg += ` (${result.penaltyPercent}%)`;
    }
    parts.push(`${penaltyMsg}.`);
  }

  if (result.creditsRefunded != null && result.creditsRefunded > 0) {
    parts.push(
      `${formatCreditsCount(result.creditsRefunded)} rimborsati sul saldo.`,
    );
  }

  return parts.join(" ");
}

function MiePrenotazioniContent() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState<BookingTab>("upcoming");
  const [bookingsByTab, setBookingsByTab] = useState<
    Record<BookingTab, BookingWithRoom[]>
  >({
    upcoming: [],
    past: [],
  });
  const [cancelSettings, setCancelSettings] = useState<BookingSettings>({
    cancelMinHours: 24,
    autoConfirmMinHours: 12,
    approvalMinHours: 6,
    modifyMinHours: 6,
    bandRequired: false,
    locked: false,
    lockedMessage: "",
    collaboratorDiscountPercent: 20,
    pendingBlocksSlot: true,
    pendingHoldHours: 4,
  });
  const [memberId, setMemberId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookingsReady, setBookingsReady] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payingCreditsId, setPayingCreditsId] = useState<string | null>(null);
  const [creditBalance, setCreditBalance] = useState<MemberCreditBalance | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nexiReturnBookingId, setNexiReturnBookingId] = useState<string | null>(
    null,
  );
  const [paymentCancelled, setPaymentCancelled] = useState(false);
  const pagaStartedRef = useRef(false);

  const bookings = bookingsByTab[tab];

  const loadBookings = useCallback(async (targetTab: BookingTab) => {
    if (!memberId) return;

    try {
      const list = await listMyBookings(supabase, memberId, targetTab);
      setBookingsByTab((current) => ({
        ...current,
        [targetTab]: list,
      }));
    } catch (err) {
      setError(
        mapUserFacingError(
          err instanceof Error ? err.message : "",
          "Impossibile caricare le prenotazioni.",
        ),
      );
    }
  }, [memberId, supabase]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setLoading(true);
      setError(null);

      try {
        const [member, settings] = await Promise.all([
          getCurrentMember(supabase),
          getBookingSettings(supabase),
        ]);
        if (member?.id) {
          const balance = await getMemberCreditBalance(supabase, member.id).catch(
            () => null,
          );
          if (!cancelled) setCreditBalance(balance);
        }

        if (cancelled) return;

        setMemberId(member?.id ?? null);
        setCancelSettings(settings);
      } catch (err) {
        if (!cancelled) {
          setError(
            mapUserFacingError(
              err instanceof Error ? err.message : "",
              "Errore di caricamento.",
            ),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  useEffect(() => {
    if (!memberId) return;
    let cancelled = false;

    setLoading(true);
    setError(null);

    void Promise.all([
      listMyBookings(supabase, memberId, "upcoming"),
      listMyBookings(supabase, memberId, "past"),
    ])
      .then(([upcoming, past]) => {
        if (!cancelled) {
          setBookingsByTab({ upcoming, past });
          setBookingsReady(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            mapUserFacingError(
              err instanceof Error ? err.message : "",
              "Impossibile caricare le prenotazioni.",
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [memberId, supabase]);

  useEffect(() => {
    const dopoPagamento = searchParams.get("dopoPagamento") === "1";
    const pagamentoAnnullato =
      searchParams.get("pagamentoAnnullato") === "1" ||
      searchParams.get("esito")?.toUpperCase() === "ANNULLO";
    if (!dopoPagamento && !pagamentoAnnullato) return;

    const id = searchParams.get("bookingId")?.trim() || null;
    setNexiReturnBookingId(
      id ?? (dopoPagamento || pagamentoAnnullato ? "" : null),
    );
    setPaymentCancelled(pagamentoAnnullato && !dopoPagamento);
    router.replace("/prenotazioni/mie", { scroll: false });
  }, [router, searchParams]);

  async function handlePay(bookingId: string) {
    if (payingId || payingCreditsId) return;

    setPayingId(bookingId);
    setMessage(null);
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
      if (!redirecting) setPayingId(null);
    }
  }

  useEffect(() => {
    const pagaId = searchParams.get("paga")?.trim();
    if (!pagaId || !bookingsReady || !memberId || pagaStartedRef.current) return;

    const booking = [...bookingsByTab.upcoming, ...bookingsByTab.past].find(
      (row) => row.id === pagaId,
    );
    pagaStartedRef.current = true;
    router.replace("/prenotazioni/mie", { scroll: false });
    if (!booking) {
      setError(
        "Questa prenotazione non è più disponibile: il pagamento non può partire.",
      );
      return;
    }
    if (bookingNeedsPayment(booking)) {
      void handlePay(booking.id);
      return;
    }
    setMessage("Questa prenotazione non è più da pagare.");
  }, [bookingsByTab, bookingsReady, memberId, router, searchParams]);

  async function handlePayWithCredits(booking: BookingWithRoom) {
    if (payingId || payingCreditsId) return;

    const cost = creditsForBookingPrice(booking.total_price_eur ?? 0);
    const available = creditBalance?.available ?? 0;
    if (creditBalance == null || available < cost || cost <= 0) {
      setError(
        creditBalance != null
          ? `Saldo crediti insufficiente: servono ${cost}, disponibili ${available}.`
          : "Impossibile verificare il saldo crediti.",
      );
      return;
    }

    setPayingCreditsId(booking.id);
    setMessage(null);
    setError(null);

    const result = await requestBookingCreditsPayment(booking.id, {
      mode: "full",
    });

    setPayingCreditsId(null);

    if (!result.success) {
      setError(
        mapUserFacingError(
          result.message ?? "",
          "Pagamento con crediti non riuscito.",
        ),
      );
      return;
    }

    setMessage(
      result.status === "pending_approval"
        ? "Crediti riservati: in attesa di approvazione."
        : "Prenotazione pagata con crediti.",
    );
    const balance = memberId
      ? await getMemberCreditBalance(supabase, memberId).catch(() => null)
      : null;
    setCreditBalance(balance);
    await loadBookings(tab);
  }

  async function handleCancel(bookingId: string) {
    setCancellingId(bookingId);
    setMessage(null);
    setError(null);

    const result = await cancelBooking(supabase, bookingId);

    setCancellingId(null);

    if (!result.success) {
      setError(result.errorMessage ?? "Annullamento non riuscito.");
      return;
    }

    setMessage(buildCancelSuccessMessage(result));
    void requestLastMinuteSyncAfterRelease(bookingId);
    void requestBookingConfirmationEmail(bookingId, { template: "cancelled" });
    void requestBookingCalendarSync(bookingId, "delete");
    await loadBookings(tab);
  }

  return (
    <main className="min-h-screen associate-gradient-page">
      <SiteHeader
        eyebrow="Sale prova"
        title="Le mie prenotazioni"
        navLinks={[
          { href: "/prenotazioni", label: "Prenota sala", mobileLabel: "Prenota" },
        ]}
        actions={<AssociateHeaderNav />}
      />

      <div className="mx-auto min-w-0 max-w-3xl px-6 py-8">
        {nexiReturnBookingId !== null ? (
          <div className="mb-6">
            <BookingPaymentReturnNotice
              bookingId={nexiReturnBookingId || undefined}
              paymentCancelled={paymentCancelled}
            />
          </div>
        ) : null}

        <p className="text-sm text-neutral-600">
          Dopo il login vedi qui tutte le tue prenotazioni. Puoi spostare l&apos;orario
          online fino a {cancelSettings.modifyMinHours} ore prima dell&apos;inizio,
          oppure annullare entro {cancelSettings.cancelMinHours} ore.
        </p>

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => setTab("upcoming")}
            className={`touch-manipulation rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "upcoming"
                ? "bg-[var(--brand)] text-white"
                : "bg-neutral-100 text-neutral-600"
            }`}
          >
            Future
          </button>
          <button
            type="button"
            onClick={() => setTab("past")}
            className={`touch-manipulation rounded-lg px-4 py-2 text-sm font-medium ${
              tab === "past"
                ? "bg-[var(--brand)] text-white"
                : "bg-neutral-100 text-neutral-600"
            }`}
          >
            Storico
          </button>
        </div>

        {loading && (
          <p className="mt-6 text-sm text-neutral-500">Caricamento…</p>
        )}

        {error && (
          <p className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {message && (
          <p className="mt-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {message}
          </p>
        )}

        {!loading && !memberId && (
          <p className="mt-6 text-sm text-neutral-500">
            <Link
              href={`/login?redirect=${encodeURIComponent(
                searchParams.get("paga")?.trim()
                  ? `/prenotazioni/mie?paga=${searchParams.get("paga")!.trim()}`
                  : "/prenotazioni/mie",
              )}`}
              className="font-medium text-[var(--brand)] underline-offset-2 hover:underline"
            >
              Accedi
            </Link>{" "}
            per vedere le tue prenotazioni.
          </p>
        )}

        {!loading && memberId && bookings.length === 0 && (
          <div className="mt-8 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center">
            <p className="text-sm text-neutral-600">
              {tab === "upcoming"
                ? "Non hai prenotazioni future."
                : "Nessuna prenotazione passata."}
            </p>
            {tab === "upcoming" && (
              <Link
                href="/prenotazioni"
                className="mt-4 inline-flex rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white"
              >
                Prenota ora
              </Link>
            )}
          </div>
        )}

        <ul className="mt-6 min-w-0 max-w-full space-y-4">
          {bookings.map((booking) => {
            const cancellable = canCancelBooking(booking.start_at, cancelSettings);
            const modifiable = canModifyBooking(booking, cancelSettings);
            const needsPayment = bookingNeedsPayment(booking);

            return (
              <li
                key={booking.id}
                className={`min-w-0 max-w-full rounded-xl border bg-white p-5 ${
                  needsPayment
                    ? "unpaid-booking-pulse cursor-pointer border-amber-700"
                    : "border-neutral-200"
                }`}
                onClick={
                  needsPayment
                    ? () => {
                        void handlePay(booking.id);
                      }
                    : undefined
                }
                onKeyDown={
                  needsPayment
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          void handlePay(booking.id);
                        }
                      }
                    : undefined
                }
                role={needsPayment ? "button" : undefined}
                tabIndex={needsPayment ? 0 : undefined}
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[var(--brand)]">
                      {booking.room?.name ?? "Sala"}
                    </p>
                    <p className="mt-1 text-sm text-neutral-700">
                      {formatBookingDateTime(booking.start_at, booking.end_at)}
                    </p>
                    {booking.total_price_eur != null && (
                      <p className="mt-1 text-sm text-neutral-500">
                        {formatEuro(booking.total_price_eur)}
                      </p>
                    )}
                    {needsPayment ? (
                      <p className="mt-1 text-sm font-medium text-[var(--brand)]">
                        Pagamento da completare · Tocca per pagare
                      </p>
                    ) : null}
                  </div>
                  <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
                    {bookingStatusLabel(booking.status, booking.payment_status)}
                  </span>
                </div>

                {tab === "upcoming" &&
                  booking.status !== "cancelled" &&
                  needsPayment && (
                    <div
                      className="mt-4 flex min-w-0 max-w-full flex-wrap items-center gap-2"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={
                          payingId === booking.id ||
                          payingCreditsId === booking.id
                        }
                        onClick={() => void handlePay(booking.id)}
                        className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
                      >
                        {payingId === booking.id
                          ? "Reindirizzamento…"
                          : "Paga con carta"}
                      </button>
                      {creditBalance != null &&
                      creditsForBookingPrice(booking.total_price_eur ?? 0) >
                        0 &&
                      creditBalance.available >=
                        creditsForBookingPrice(
                          booking.total_price_eur ?? 0,
                        ) ? (
                        <button
                          type="button"
                          disabled={
                            payingId === booking.id ||
                            payingCreditsId === booking.id
                          }
                          onClick={() => void handlePayWithCredits(booking)}
                          className="rounded-lg border border-[var(--brand)] bg-white px-4 py-2 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-60"
                        >
                          {payingCreditsId === booking.id
                            ? "Pagamento crediti…"
                            : `Paga con crediti (${creditsForBookingPrice(booking.total_price_eur ?? 0)})`}
                        </button>
                      ) : null}
                    </div>
                  )}

                {tab === "upcoming" && booking.status !== "cancelled" && (
                  <div
                    className="mt-4 min-w-0 max-w-full space-y-2"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    {modifiable ? (
                      <>
                        <BookingModifyPanel
                          booking={booking}
                          settings={cancelSettings}
                          onSuccess={(msg) => {
                            setMessage(msg);
                            setError(null);
                            void loadBookings(tab);
                          }}
                          onError={(msg) => {
                            setError(msg);
                            setMessage(null);
                          }}
                          onCalendarSync={(bookingId) => {
                            void requestBookingCalendarSync(bookingId);
                          }}
                        />
                        <BookingExtrasEditPanel
                          booking={booking}
                          settings={cancelSettings}
                          onSuccess={(msg) => {
                            setMessage(msg);
                            setError(null);
                            void loadBookings(tab);
                          }}
                          onError={(msg) => {
                            setError(msg);
                            setMessage(null);
                          }}
                          onCalendarSync={(bookingId) => {
                            void requestBookingCalendarSync(bookingId);
                          }}
                        />
                      </>
                    ) : (
                      <p className="text-xs text-neutral-500">
                        Spostamento non disponibile online (meno di{" "}
                        {cancelSettings.modifyMinHours} ore). Contatta la
                        segreteria.
                      </p>
                    )}

                    {cancellable ? (
                      <button
                        type="button"
                        disabled={cancellingId === booking.id}
                        onClick={() => void handleCancel(booking.id)}
                        className="block text-sm font-medium text-red-700 underline disabled:opacity-50"
                      >
                        {cancellingId === booking.id
                          ? "Annullamento…"
                          : "Annulla prenotazione"}
                      </button>
                    ) : (
                      <p className="text-xs text-neutral-500">
                        Annullamento non disponibile online (meno di{" "}
                        {cancelSettings.cancelMinHours} ore). Contatta la
                        segreteria.
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
