"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import {
  BOOKING_MICROPHONE_COUNTS,
  adminUpdateBooking,
  bookingAdminCancelSupportsPenaltyWaive,
  bookingHasCancelCreditAdjustment,
  bookingPaymentMethodLabel,
  bookingPaymentStatusLabel,
  bookingStatusLabel,
  calculateBookingPrice,
  createBooking,
  createMusicaInsiemeBooking,
  memberTeachesSubjectSlug,
  MUSICA_INSIEME_SUBJECT_SLUG,
  creditsForBookingPrice,
  debitBookingCredits,
  describeBookingPaymentForAdmin,
  durationOptionsForRoom,
  formatCreditsCount,
  formatDurationLabel,
  formatEuro,
  getMemberCreditBalance,
  getAdminBookingById,
  listMembers,
  listProviSchedule,
  proviDaSoloDiscountTotalEur,
  romeLocalInputToUtcIso,
  utcIsoToRomeLocalInput,
  type AdminBookingDetail,
  type MemberSummary,
  type ProviScheduleEntry,
  type Room,
  type SettlementMethod,
} from "@musicpro/database";

import {
  AdminBookingProviPriceFields,
  parseAdminTotalPriceEur,
} from "@/components/admin/admin-booking-provi-price-fields";
import { BookingEmailLogPanel } from "@/components/admin/booking-email-log-panel";
import { BookingWhatsAppLink } from "@/components/admin/booking-whatsapp-link";
import { SettlementMethodPicker } from "@/components/admin/settlement-method-picker";
import { memberPhoneTelHref } from "@/lib/booking/whatsapp-url";
import { requestBookingCalendarSync } from "@/lib/calendar/sync-booking";
import { requestBookingConfirmationEmail } from "@/lib/booking/send-confirmation-email";
import { requestParticipantInviteEmails } from "@/lib/booking/send-participant-invite-emails";
import { proviDaSoloSlotIssue } from "@/lib/admin/provi-da-solo-slot-issue";
import { createClient } from "@/lib/supabase/client";

export type BookingCalendarDraft = {
  roomId: string;
  startLocal: string;
  durationMinutes: number;
};

export type AdminBookingCreateKind = "standard" | "musica_insieme";

const MUSICA_HOST_SETUP_HINT =
  "Il docente host deve avere la materia «Musica di Insieme» in rubrica: apri l’anagrafica → Didattica → Materie, spunta Musica di Insieme e salva.";

type ExternalPreview = {
  title: string;
  roomName: string | null;
  startsAt: string;
  endsAt: string;
};

interface BookingCalendarDialogProps {
  mode: "create" | "edit" | "external";
  bookingId?: string;
  draft?: BookingCalendarDraft;
  external?: ExternalPreview;
  rooms: Room[];
  onClose: () => void;
  onSaved: () => void;
}

function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function formatWhen(startsAt: string, endsAt: string): string {
  const fmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  const endFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${fmt.format(new Date(startsAt))} – ${endFmt.format(new Date(endsAt))}`;
}

export function BookingCalendarDialog({
  mode,
  bookingId,
  draft,
  external,
  rooms,
  onClose,
  onSaved,
}: BookingCalendarDialogProps) {
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(mode === "edit");
  const [booking, setBooking] = useState<AdminBookingDetail | null>(null);
  const [bookingKind, setBookingKind] =
    useState<AdminBookingCreateKind>("standard");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<MemberSummary[]>([]);
  const [selectedMember, setSelectedMember] = useState<MemberSummary | null>(
    null,
  );
  const [memberId, setMemberId] = useState("");
  const [roomId, setRoomId] = useState(
    draft?.roomId ?? rooms[0]?.id ?? "",
  );
  const [startLocal, setStartLocal] = useState(draft?.startLocal ?? "");
  const [durationMinutes, setDurationMinutes] = useState(
    draft?.durationMinutes ?? rooms[0]?.default_duration_minutes ?? 120,
  );
  const [notes, setNotes] = useState("");
  const [microphoneCount, setMicrophoneCount] = useState(0);
  const [proviDaSolo, setProviDaSolo] = useState(false);
  const [totalPriceEur, setTotalPriceEur] = useState("");
  const [settlementMethod, setSettlementMethod] =
    useState<SettlementMethod | null>(null);
  const [sendEmail, setSendEmail] = useState(true);
  const [sendConfirmEmail, setSendConfirmEmail] = useState(false);
  const [includePayment, setIncludePayment] = useState(false);
  const [creditAvailable, setCreditAvailable] = useState<number | null>(null);
  const [useCredits, setUseCredits] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proviSchedule, setProviSchedule] = useState<ProviScheduleEntry[]>([]);
  const [musicaGuests, setMusicaGuests] = useState<
    { firstName: string; lastName: string; email: string }[]
  >([{ firstName: "", lastName: "", email: "" }]);

  useEffect(() => {
    if (bookingKind === "musica_insieme" && mode === "create") {
      setSendConfirmEmail(true);
    }
  }, [bookingKind, mode]);

  useEffect(() => {
    if (mode !== "edit" || !bookingId) return;
    let cancelled = false;
    setLoading(true);
    void getAdminBookingById(supabase, bookingId)
      .then((row) => {
        if (cancelled || !row) return;
        setBooking(row);
        setRoomId(row.room_id);
        setStartLocal(utcIsoToRomeLocalInput(row.start_at));
        setDurationMinutes(
          row.duration_minutes ??
            Math.round(
              (new Date(row.end_at).getTime() -
                new Date(row.start_at).getTime()) /
                60_000,
            ),
        );
        setNotes(row.notes ?? "");
        setMicrophoneCount(row.microphone_count ?? 0);
        setProviDaSolo(Boolean(row.provi_da_solo));
        setTotalPriceEur(String(row.total_price_eur ?? ""));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossibile caricare la prenotazione.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, mode, supabase]);

  useEffect(() => {
    if (mode !== "create" || selectedMember) return;
    const term = memberSearch.trim();
    if (term.length < 2) {
      setMemberResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void listMembers(supabase, term)
        .then(setMemberResults)
        .catch(() => setMemberResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [memberSearch, mode, selectedMember, supabase]);

  useEffect(() => {
    if (mode !== "create") return;
    setSelectedMember(null);
    setMemberId("");
    setMemberSearch("");
    setMemberResults([]);
  }, [bookingKind, mode]);

  useEffect(() => {
    if (mode !== "create" || !memberId) {
      setCreditAvailable(null);
      setUseCredits(false);
      return;
    }
    let cancelled = false;
    setCreditAvailable(null);
    setUseCredits(false);
    void getMemberCreditBalance(supabase, memberId)
      .then((balance) => {
        if (!cancelled) setCreditAvailable(Math.max(0, balance.available));
      })
      .catch(() => {
        if (!cancelled) setCreditAvailable(0);
      });
    return () => {
      cancelled = true;
    };
  }, [memberId, mode, supabase]);

  const selectedRoom =
    rooms.find((room) => room.id === roomId) ?? rooms[0] ?? null;

  useEffect(() => {
    if (!selectedRoom?.id || !selectedRoom.provi_da_solo_enabled) {
      setProviSchedule([]);
      return;
    }
    let cancelled = false;
    void listProviSchedule(supabase, selectedRoom.id)
      .then((rows) => {
        if (!cancelled) setProviSchedule(rows);
      })
      .catch(() => {
        if (!cancelled) setProviSchedule([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedRoom?.id, selectedRoom?.provi_da_solo_enabled, supabase]);

  const durationOptions = selectedRoom
    ? durationOptionsForRoom(selectedRoom, durationMinutes)
    : [durationMinutes];

  const computedPrice = useMemo(() => {
    if (!selectedRoom) return booking?.total_price_eur ?? 0;
    let price = calculateBookingPrice(selectedRoom, durationMinutes);
    if (proviDaSolo && selectedRoom.provi_da_solo_discount_eur > 0) {
      price = Math.max(
        0,
        price -
          proviDaSoloDiscountTotalEur(
            selectedRoom.provi_da_solo_discount_eur,
            durationMinutes,
          ),
      );
    }
    return price;
  }, [booking?.total_price_eur, durationMinutes, proviDaSolo, selectedRoom]);

  const parsedTotalPrice = parseAdminTotalPriceEur(totalPriceEur);
  const priceChanged =
    mode === "edit" &&
    booking != null &&
    parsedTotalPrice != null &&
    Math.abs(parsedTotalPrice - (booking.total_price_eur ?? 0)) > 0.009;
  const priceIncrease =
    priceChanged &&
    parsedTotalPrice != null &&
    parsedTotalPrice > (booking?.total_price_eur ?? 0);
  const creditCost = creditsForBookingPrice(computedPrice);
  const creditsToApply =
    creditAvailable == null
      ? 0
      : Math.round(Math.min(creditAvailable, creditCost) * 100) / 100;
  const creditsCoverEstimate =
    creditsToApply > 0 && creditsToApply + 0.001 >= creditCost;

  const isMusicaInsiemeCreate =
    mode === "create" && bookingKind === "musica_insieme";

  const proviSlotIssue =
    !isMusicaInsiemeCreate &&
    proviDaSolo &&
    selectedRoom?.provi_da_solo_enabled
      ? proviDaSoloSlotIssue(
          startLocal,
          durationMinutes,
          selectedRoom.name,
          proviSchedule,
        )
      : null;

  useEffect(() => {
    setError(null);
  }, [startLocal, roomId, durationMinutes, proviDaSolo, memberId]);

  useEffect(() => {
    if (mode !== "create" || isMusicaInsiemeCreate) return;
    setTotalPriceEur(computedPrice.toFixed(2));
  }, [computedPrice, isMusicaInsiemeCreate, mode]);

  useEffect(() => {
    if (!priceChanged) {
      setSettlementMethod(null);
      return;
    }
    if (!priceIncrease && settlementMethod === "upgrade_gratuito") {
      setSettlementMethod(null);
    }
  }, [priceChanged, priceIncrease, settlementMethod]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const startAt = romeLocalInputToUtcIso(startLocal);
      const endAt = addMinutesIso(startAt, durationMinutes);

      if (proviSlotIssue) {
        setError(proviSlotIssue);
        return;
      }

      if (mode === "create") {
        if (bookingKind === "musica_insieme") {
          if (!memberId) {
            setError("Seleziona il docente host Musica di Insieme.");
            return;
          }
          const hostTeachesMusica = await memberTeachesSubjectSlug(
            supabase,
            memberId,
            MUSICA_INSIEME_SUBJECT_SLUG,
          );
          if (!hostTeachesMusica) {
            setError(MUSICA_HOST_SETUP_HINT);
            return;
          }
          const participants = musicaGuests
            .map((row) => ({
              firstName: row.firstName.trim(),
              lastName: row.lastName.trim(),
              email: row.email.trim(),
            }))
            .filter(
              (row) =>
                row.firstName.length > 0 &&
                row.lastName.length > 0 &&
                row.email.length > 0,
            );
          const result = await createMusicaInsiemeBooking(supabase, {
            roomId,
            startAt,
            endAt,
            hostMemberId: memberId,
            participants,
          });
          if (!result.success || !result.bookingId) {
            setError(
              result.errorCode === "NOT_MUSICA_DOCENTE"
                ? MUSICA_HOST_SETUP_HINT
                : (result.errorMessage ??
                    "Creazione Musica di Insieme non riuscita."),
            );
            return;
          }

          await requestBookingCalendarSync(result.bookingId);
          if (sendConfirmEmail && participants.length > 0) {
            void requestParticipantInviteEmails(result.bookingId);
          }
          onSaved();
          onClose();
          return;
        }
        if (!memberId) {
          setError("Seleziona un associato.");
          return;
        }
        const result = await createBooking(supabase, {
          roomId,
          memberId,
          startAt,
          endAt,
          notes,
          microphoneCount,
          proviDaSolo,
        });
        if (!result.success) {
          setError(result.errorMessage ?? "Creazione non riuscita.");
          return;
        }
        if (!result.bookingId) {
          setError("Prenotazione creata ma ID non disponibile.");
          return;
        }

        const createTotal = parseAdminTotalPriceEur(totalPriceEur);
        if (
          createTotal != null &&
          Math.abs(createTotal - (result.totalPriceEur ?? computedPrice)) >
            0.009
        ) {
          const pricePatch = await adminUpdateBooking(
            supabase,
            result.bookingId,
            {
              roomId,
              startAt,
              endAt,
              notes,
              proviDaSolo,
              totalPriceOverrideEur: createTotal,
            },
          );
          if (!pricePatch.success) {
            setError(
              pricePatch.errorMessage ??
                "Prenotazione creata ma importo personalizzato non salvato.",
            );
            return;
          }
        }

        await requestBookingCalendarSync(result.bookingId);

        const serverCost = creditsForBookingPrice(
          result.totalPriceEur ?? computedPrice,
        );
        const creditsToDebit =
          useCredits && creditAvailable != null
            ? Math.round(Math.min(creditAvailable, serverCost) * 100) / 100
            : 0;
        if (creditsToDebit > 0) {
          const debit = await debitBookingCredits(
            supabase,
            result.bookingId,
            creditsToDebit,
          );
          if (!debit.success) {
            setError(
              debit.errorMessage ??
                "Prenotazione creata, ma i crediti non sono stati scalati.",
            );
            return;
          }
        }
        const creditsCoverTotal =
          creditsToDebit > 0 && creditsToDebit + 0.001 >= serverCost;

        if (includePayment && !creditsCoverTotal) {
          const paymentResp = await fetch(
            `/api/admin/bookings/${encodeURIComponent(result.bookingId)}/init-payment`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sendEmail: true }),
              credentials: "same-origin",
            },
          );
          const paymentData = (await paymentResp.json()) as {
            success?: boolean;
            message?: string;
            emailSent?: boolean;
          };
          if (!paymentResp.ok || paymentData.success === false) {
            setError(
              paymentData.message ??
                "Prenotazione creata ma preparazione pagamento non riuscita.",
            );
            return;
          }
        } else if (sendConfirmEmail || (includePayment && creditsCoverTotal)) {
          void requestBookingConfirmationEmail(result.bookingId, {
            template: "confirm",
          });
        }
        onSaved();
        onClose();
        return;
      }

      if (!booking) return;

      if (parsedTotalPrice == null) {
        setError("Inserisci un importo totale valido.");
        return;
      }

      if (priceChanged && !settlementMethod) {
        setError("Seleziona come saldare la differenza di prezzo.");
        return;
      }

      const result = await adminUpdateBooking(supabase, booking.id, {
        roomId,
        startAt,
        endAt,
        notes,
        microphoneCount,
        proviDaSolo,
        totalPriceOverrideEur: parsedTotalPrice,
        settlementMethod: priceChanged ? settlementMethod ?? undefined : undefined,
      });

      if (!result.success) {
        setError(result.errorMessage ?? "Salvataggio non riuscito.");
        return;
      }

      await requestBookingCalendarSync(booking.id);
      if (sendEmail) {
        void requestBookingConfirmationEmail(booking.id, {
          template: "modified",
          upgradeGratuito: settlementMethod === "upgrade_gratuito",
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operazione non riuscita.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(skipPenalty: boolean) {
    if (!bookingId || !booking) return;

    setDeleting(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/admin/bookings/${encodeURIComponent(bookingId)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ skipPenalty }),
          credentials: "same-origin",
        },
      );

      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
        stripeRefundWarning?: string | null;
      };

      if (!response.ok || !payload.success) {
        setError(payload.message ?? "Eliminazione non riuscita.");
        return;
      }

      if (payload.stripeRefundWarning) {
        setError(payload.stripeRefundWarning);
        return;
      }

      await requestBookingCalendarSync(bookingId, "delete");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Eliminazione non riuscita.");
    } finally {
      setDeleting(false);
      setDeleteConfirmOpen(false);
    }
  }

  const canDelete =
    mode === "edit" &&
    booking != null &&
    booking.status !== "cancelled";

  const deletePaymentLines = useMemo(
    () => (booking ? describeBookingPaymentForAdmin(booking) : []),
    [booking],
  );

  const hasCreditAdjustment =
    booking != null && bookingHasCancelCreditAdjustment(booking);
  const canWaivePenalty =
    booking != null && bookingAdminCancelSupportsPenaltyWaive(booking);

  const deleteHint = useMemo(() => {
    if (!booking) return null;
    if (!hasCreditAdjustment) {
      return "La prenotazione verrà annullata. Non c’è nulla da riaccreditare.";
    }
    if (!canWaivePenalty) {
      return "I crediti riservati torneranno sul saldo. Non c’è penale da applicare.";
    }
    return "«Elimina» applica le regole di penale sui crediti/euro già pagati. «Elimina senza penale» restituisce l’intero importo in crediti sul saldo.";
  }, [booking, canWaivePenalty, hasCreditAdjustment]);

  const title =
    mode === "create"
      ? "Nuova prenotazione"
      : mode === "external"
        ? "Evento calendario esterno"
        : "Prenotazione";

  return (
    <div className="fixed inset-0 z-50 box-border flex h-[100dvh] max-h-[100dvh] w-full max-w-full items-end justify-center overflow-hidden bg-black/40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[min(calc(100dvh-1.5rem-env(safe-area-inset-bottom)),40rem)] min-h-0 min-w-0 w-full max-w-full flex-col overflow-hidden rounded-xl bg-white p-4 shadow-lg sm:max-w-lg sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-[var(--brand)]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-neutral-500 hover:text-neutral-800"
          >
            Chiudi
          </button>
        </div>

        {mode === "external" && external ? (
          <div className="mt-4 space-y-3 text-sm">
            <p className="font-medium text-neutral-900">{external.title}</p>
            <p className="text-neutral-600">
              {formatWhen(external.startsAt, external.endsAt)}
            </p>
            {external.roomName ? (
              <p className="text-neutral-600">Sala: {external.roomName}</p>
            ) : null}
            <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-neutral-600">
              Evento importato da calendario esterno: non modificabile da qui.
            </p>
          </div>
        ) : loading ? (
          <p className="mt-4 text-sm text-neutral-500">Caricamento…</p>
        ) : (
          <form
            noValidate
            onSubmit={(e) => void handleSave(e)}
            className="mt-3 flex min-h-0 min-w-0 max-w-full flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overflow-x-clip pr-0.5">
            {mode === "edit" && booking ? (
              <div className="rounded-lg border border-neutral-100 bg-neutral-50 px-2.5 py-2 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <p className="font-medium text-neutral-900">
                    {booking.member
                      ? `${booking.member.first_name} ${booking.member.last_name}`.trim()
                      : "Associato"}
                  </p>
                  {booking.member?.phone ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={
                          memberPhoneTelHref(booking.member.phone) ?? undefined
                        }
                        className="text-sm font-medium text-[var(--brand)] hover:underline"
                      >
                        {booking.member.phone}
                      </a>
                      <BookingWhatsAppLink booking={booking} compact />
                    </div>
                  ) : (
                    <span className="text-xs text-neutral-500">
                      Tel. non in anagrafica
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-neutral-600">
                  {bookingStatusLabel(booking.status, booking.payment_status)}
                  {" · "}
                  {bookingPaymentStatusLabel(booking.payment_status)}
                  {booking.payment_method
                    ? ` · ${bookingPaymentMethodLabel(booking.payment_method)}`
                    : ""}
                  {(booking.credits_held > 0 ||
                    (booking.credits_used != null &&
                      booking.credits_used > 0)) && (
                    <>
                      {" · "}
                      {booking.credits_held > 0
                        ? `Riservati ${booking.credits_held}`
                        : null}
                      {booking.credits_used != null && booking.credits_used > 0
                        ? `${booking.credits_held > 0 ? " · " : ""}Addebitati ${booking.credits_used}`
                        : null}
                    </>
                  )}
                </p>
              </div>
            ) : null}

            {mode === "edit" && bookingId ? (
              <BookingEmailLogPanel
                bookingId={bookingId}
                memberEmail={booking?.member?.email}
                compact
              />
            ) : null}

            {mode === "create" ? (
              <div>
                <label className="block text-xs font-medium text-neutral-600">
                  Tipo prenotazione
                </label>
                <select
                  value={bookingKind}
                  onChange={(e) =>
                    setBookingKind(e.target.value as AdminBookingCreateKind)
                  }
                  className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                >
                  <option value="standard">Standard (associato paga)</option>
                  <option value="musica_insieme">
                    Musica di Insieme (docente host)
                  </option>
                </select>
              </div>
            ) : null}

            {mode === "create" ? (
              <div>
                <label className="block text-xs font-medium text-neutral-600">
                  {isMusicaInsiemeCreate
                    ? "Docente host (Musica di Insieme)"
                    : "Associato"}
                </label>
                {selectedMember ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-neutral-100 px-3 py-1.5 text-sm text-neutral-900">
                      {`${selectedMember.lastName} ${selectedMember.firstName}`.trim()}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMember(null);
                        setMemberId("");
                        setMemberSearch("");
                        setMemberResults([]);
                      }}
                      className="text-sm font-medium text-[var(--brand)] hover:underline"
                    >
                      Cambia
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => {
                        setMemberSearch(e.target.value);
                        setMemberId("");
                      }}
                      placeholder={
                        isMusicaInsiemeCreate
                          ? "Cerca docente per nome…"
                          : "Cerca per nome…"
                      }
                      autoComplete="off"
                      className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                    />
                    {memberSearch.trim().length >= 2 &&
                    memberResults.length > 0 ? (
                      <ul className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-neutral-200">
                        {memberResults.map((member) => {
                          const label =
                            `${member.lastName} ${member.firstName}`.trim();
                          return (
                            <li key={member.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMember(member);
                                  setMemberId(member.id);
                                  setMemberSearch("");
                                  setMemberResults([]);
                                }}
                                className="block w-full px-3 py-2 text-left text-sm hover:bg-neutral-50"
                              >
                                {label}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : memberSearch.trim().length >= 2 ? (
                      <p className="mt-1 text-xs text-neutral-500">
                        Nessun risultato.
                      </p>
                    ) : null}
                  </>
                )}
                {isMusicaInsiemeCreate ? (
                  <div className="mt-2 space-y-2">
                    <p className="rounded-lg border border-[var(--brand)]/15 bg-[var(--brand)]/5 px-3 py-2 text-xs text-neutral-700">
                      Il docente host non paga la sala. I partecipanti invitati
                      (se li aggiungi) ricevono un link per la quota (Nexi).
                    </p>
                    <p className="text-xs text-neutral-600">
                      Chi può essere host: docente con materia{" "}
                      <strong>Musica di Insieme</strong> in{" "}
                      <Link
                        href="/admin/associati"
                        className="font-medium text-[var(--brand)] hover:underline"
                      >
                        Rubrica
                      </Link>
                      {" → "}
                      anagrafica completa → <strong>Didattica</strong> →
                      Materie (non è un «corso» separato).
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {mode === "create" && isMusicaInsiemeCreate ? (
              <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/80 p-3">
                <p className="text-xs font-medium text-neutral-700">
                  Partecipanti (quota sala){" "}
                  <span className="font-normal text-neutral-500">
                    — facoltativo in creazione
                  </span>
                </p>
                {musicaGuests.map((row, index) => (
                  <div
                    key={`musica-guest-${index}`}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={row.firstName}
                      onChange={(e) =>
                        setMusicaGuests((prev) =>
                          prev.map((g, i) =>
                            i === index
                              ? { ...g, firstName: e.target.value }
                              : g,
                          ),
                        )
                      }
                      placeholder="Nome"
                      className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                    />
                    <input
                      type="text"
                      value={row.lastName}
                      onChange={(e) =>
                        setMusicaGuests((prev) =>
                          prev.map((g, i) =>
                            i === index
                              ? { ...g, lastName: e.target.value }
                              : g,
                          ),
                        )
                      }
                      placeholder="Cognome"
                      className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                    />
                    <input
                      type="email"
                      value={row.email}
                      onChange={(e) =>
                        setMusicaGuests((prev) =>
                          prev.map((g, i) =>
                            i === index ? { ...g, email: e.target.value } : g,
                          ),
                        )
                      }
                      placeholder="Email"
                      className="min-w-0 flex-[1.4] rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setMusicaGuests((prev) => [
                      ...prev,
                      { firstName: "", lastName: "", email: "" },
                    ])
                  }
                  className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-sm font-medium text-neutral-700 hover:bg-white"
                >
                  + Partecipante
                </button>
              </div>
            ) : null}

            <div className="grid min-w-0 max-w-full grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="col-span-2 min-w-0 sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600">
                  Sala
                </label>
                <select
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="mt-0.5 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                >
                  {rooms.map((room) => (
                    <option key={room.id} value={room.id}>
                      {room.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-neutral-600">
                  Mic.
                </label>
                <select
                  value={microphoneCount}
                  onChange={(e) => setMicrophoneCount(Number(e.target.value))}
                  className="mt-0.5 w-full min-w-0 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                >
                  {BOOKING_MICROPHONE_COUNTS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 min-w-0 max-w-full overflow-x-clip sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600">
                  Inizio
                </label>
                <input
                  type="datetime-local"
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="mt-0.5 block box-border w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                  style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}
                />
              </div>
              <div className="col-span-2 min-w-0 max-w-full sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-600">
                  Durata
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) =>
                    setDurationMinutes(Number(e.target.value))
                  }
                  className="mt-0.5 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                >
                  {durationOptions.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {formatDurationLabel(minutes)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-4">
                <label className="block text-xs font-medium text-neutral-600">
                  Note
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={1}
                  className="mt-0.5 w-full min-w-0 rounded-lg border border-neutral-300 px-2 py-1.5 text-sm"
                  placeholder="Visibili in Google Calendar"
                />
              </div>
            </div>

            {!isMusicaInsiemeCreate ? (
              <AdminBookingProviPriceFields
                idPrefix="calendar-dialog"
                dense={mode === "edit"}
                selectedRoom={selectedRoom}
                durationMinutes={durationMinutes}
                computedPrice={computedPrice}
                proviDaSolo={proviDaSolo}
                onProviDaSoloChange={setProviDaSolo}
                totalPriceEur={totalPriceEur}
                onTotalPriceEurChange={setTotalPriceEur}
                onApplyComputedPrice={() =>
                  setTotalPriceEur(computedPrice.toFixed(2))
                }
                slotWarning={proviSlotIssue}
              />
            ) : (
              <p className="text-sm text-neutral-600">
                Host:{" "}
                <span className="font-semibold text-neutral-900">
                  {formatEuro(0)}
                </span>
                <span className="mt-0.5 block text-xs text-neutral-500">
                  Tariffa sala stimata {formatEuro(computedPrice)} — ripartita
                  tra i partecipanti paganti.
                </span>
              </p>
            )}

            {priceChanged ? (
              <SettlementMethodPicker
                value={settlementMethod}
                onChange={(method) => {
                  setSettlementMethod(method);
                  if (method === "upgrade_gratuito") setSendEmail(true);
                }}
                originalPaymentMethod={booking?.payment_method ?? null}
                allowUpgradeGratuito={priceIncrease}
              />
            ) : null}

            {mode === "create" && isMusicaInsiemeCreate ? (
              <label className="flex items-start gap-2 text-sm text-neutral-700">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={sendConfirmEmail}
                  onChange={(e) => setSendConfirmEmail(e.target.checked)}
                />
                <span>
                  Invia email invito ai partecipanti
                  <span className="mt-0.5 block text-xs text-neutral-500">
                    Link personale per pagare la quota sala.
                  </span>
                </span>
              </label>
            ) : null}

            {mode === "create" && !isMusicaInsiemeCreate ? (
              <div className="space-y-2 rounded-lg border border-neutral-100 bg-neutral-50 px-3 py-3">
                {creditsToApply > 0 ? (
                  <label className="flex items-start gap-2 text-sm text-neutral-700">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={useCredits}
                      onChange={(e) => setUseCredits(e.target.checked)}
                    />
                    <span>
                      Scala {formatCreditsCount(creditsToApply)}
                      <span className="mt-0.5 block text-xs text-neutral-500">
                        Saldo {formatCreditsCount(creditAvailable ?? 0)}
                        {creditsCoverEstimate
                          ? ". Copre il totale."
                          : `. Resta ${formatEuro(Math.max(0, creditCost - creditsToApply))} da saldare.`}
                      </span>
                    </span>
                  </label>
                ) : null}
                <label className="flex items-start gap-2 text-sm text-neutral-700">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={sendConfirmEmail}
                    disabled={includePayment}
                    onChange={(e) => setSendConfirmEmail(e.target.checked)}
                  />
                  <span>
                    Invia email di conferma
                    <span className="mt-0.5 block text-xs text-neutral-500">
                      Email con dettagli prenotazione, come se fosse già pagata e
                      confermata.
                    </span>
                  </span>
                </label>
                <label className="flex items-start gap-2 text-sm text-neutral-700">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={includePayment}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIncludePayment(checked);
                      if (checked) setSendConfirmEmail(false);
                    }}
                  />
                  <span>
                    Aggiungi estremi per pagamento
                    <span className="mt-0.5 block text-xs text-neutral-500">
                      La prenotazione resta non pagata; l&apos;email include un
                      link per pagare online.
                    </span>
                  </span>
                </label>
              </div>
            ) : null}

            {mode === "edit" ? (
              <label className="flex items-center gap-2 text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                />
                Invia email di modifica
              </label>
            ) : null}

            </div>

            {error ? (
              <p
                role="alert"
                className="mt-2 shrink-0 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-sm text-red-700"
              >
                {error}
              </p>
            ) : null}

            {deleteConfirmOpen ? (
              <div className="rounded-lg border border-red-200 bg-red-50/60 p-4">
                <p className="text-sm font-medium text-red-900">
                  Eliminare questa prenotazione?
                </p>
                {deletePaymentLines.length > 0 ? (
                  <ul className="mt-2 list-inside list-disc space-y-0.5 text-sm text-red-900">
                    {deletePaymentLines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                ) : null}
                {deleteHint ? (
                  <p className="mt-2 text-sm text-red-800">{deleteHint}</p>
                ) : null}
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => {
                      setDeleteConfirmOpen(false);
                      setError(null);
                    }}
                    className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete(false)}
                    className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50 disabled:opacity-50"
                  >
                    {deleting ? "Eliminazione…" : "Elimina"}
                  </button>
                  {canWaivePenalty ? (
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDelete(true)}
                      className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
                    >
                      {deleting ? "Eliminazione…" : "Elimina senza penale"}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
            <div className="mt-2 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-2">
              <div>
                {canDelete ? (
                  <button
                    type="button"
                    disabled={saving || deleting}
                    onClick={() => {
                      setError(null);
                      setDeleteConfirmOpen(true);
                    }}
                    className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Elimina
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
              {mode === "edit" && bookingId ? (
                <Link
                  href={`/admin/prenotazioni/${bookingId}`}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50"
                >
                  APRI DETTAGLIO
                </Link>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-50"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
              >
                {saving ? "Salvataggio…" : mode === "create" ? "Crea" : "Salva"}
              </button>
              </div>
            </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
