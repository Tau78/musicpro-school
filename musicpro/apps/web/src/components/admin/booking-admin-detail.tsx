"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  adminUpdateBooking,
  bookingAuditActionLabel,
  bookingPaymentMethodLabel,
  bookingPaymentStatusLabel,
  bookingStatusLabel,
  calculateBookingPrice,
  proviDaSoloDiscountTotalEur,
  durationOptionsForRoom,
  formatBookingDateTime,
  formatCreditsCount,
  formatDurationLabel,
  formatEuro,
  listBookingAuditLog,
  romeLocalInputToUtcIso,
  settlementMethodLabel,
  type AdminBookingDetail,
  type BookingAuditLogEntry,
  type BookingPaymentStatus,
  type Room,
  type SettlementMethod,
  utcIsoToRomeLocalInput,
} from "@musicpro/database";

import {
  AdminBookingProviPriceFields,
  parseAdminTotalPriceEur,
} from "@/components/admin/admin-booking-provi-price-fields";
import { BookingEmailLogPanel } from "@/components/admin/booking-email-log-panel";
import { SettlementMethodPicker } from "@/components/admin/settlement-method-picker";
import { requestBookingCalendarSync } from "@/lib/calendar/sync-booking";
import { requestBookingConfirmationEmail } from "@/lib/booking/send-confirmation-email";
import { createClient } from "@/lib/supabase/client";

interface BookingAdminDetailProps {
  booking: AdminBookingDetail;
  rooms: Room[];
}

function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function auditSummary(entry: BookingAuditLogEntry): string {
  const changes = entry.changes;
  if (!changes) return bookingAuditActionLabel(entry.action);

  const parts: string[] = [];
  const priceChange = changes.total_price_eur as
    | { old?: number; new?: number }
    | undefined;
  if (priceChange?.old != null && priceChange?.new != null) {
    parts.push(
      `Prezzo ${formatEuro(priceChange.old)} → ${formatEuro(priceChange.new)}`,
    );
  }

  const roomChange = changes.room_id as { old?: string; new?: string } | undefined;
  if (roomChange?.old && roomChange?.new && roomChange.old !== roomChange.new) {
    parts.push("Cambio sala");
  }

  const startChange = changes.start_at as { old?: string; new?: string } | undefined;
  if (startChange?.old && startChange?.new && startChange.old !== startChange.new) {
    parts.push("Orario modificato");
  }

  const settlement = changes.settlement_method as string | undefined;
  if (settlement) {
    parts.push(
      `Saldo: ${
        settlement === "credits" ||
        settlement === "cash" ||
        settlement === "original_method" ||
        settlement === "upgrade_gratuito"
          ? settlementMethodLabel(settlement)
          : settlement
      }`,
    );
  }

  return parts.length > 0 ? parts.join(" · ") : bookingAuditActionLabel(entry.action);
}

export function BookingAdminDetail({ booking, rooms }: BookingAdminDetailProps) {
  const router = useRouter();
  const supabase = createClient();

  const initialRoom =
    rooms.find((room) => room.id === booking.room_id) ?? rooms[0] ?? null;

  const [roomId, setRoomId] = useState(booking.room_id);
  const [startLocal, setStartLocal] = useState(() =>
    utcIsoToRomeLocalInput(booking.start_at),
  );
  const [durationMinutes, setDurationMinutes] = useState(
    booking.duration_minutes ??
      Math.round(
        (new Date(booking.end_at).getTime() -
          new Date(booking.start_at).getTime()) /
          60_000,
      ),
  );
  const [notes, setNotes] = useState(booking.notes ?? "");
  const [proviDaSolo, setProviDaSolo] = useState(Boolean(booking.provi_da_solo));
  const [totalPriceEur, setTotalPriceEur] = useState(() =>
    String(booking.total_price_eur ?? ""),
  );
  const [settlementMethod, setSettlementMethod] =
    useState<SettlementMethod | null>(null);
  const [auditLog, setAuditLog] = useState<BookingAuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [emailLogRefresh, setEmailLogRefresh] = useState(0);
  const [saving, setSaving] = useState(false);
  const [sendEmail, setSendEmail] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<BookingPaymentStatus>(
    booking.payment_status,
  );
  const [paymentMethod, setPaymentMethod] = useState(booking.payment_method);
  const [paidAt, setPaidAt] = useState(booking.paid_at);
  const [paymentActing, setPaymentActing] = useState<
    "cash" | "link" | null
  >(null);
  const [companions, setCompanions] = useState<
    Array<{
      first_name: string;
      last_name: string;
      email: string;
      path: string;
      status: string;
    }>
  >([]);

  const selectedRoom = rooms.find((room) => room.id === roomId) ?? initialRoom;
  const durationOptions = selectedRoom
    ? durationOptionsForRoom(selectedRoom, durationMinutes)
    : [durationMinutes];

  const effectiveProviDaSolo =
    proviDaSolo && (selectedRoom?.provi_da_solo_enabled ?? false);

  const resetPriceAfterProviClearRef = useRef(false);

  useEffect(() => {
    if (selectedRoom?.provi_da_solo_enabled) {
      resetPriceAfterProviClearRef.current = false;
      return;
    }
    setProviDaSolo((prev) => {
      if (prev) resetPriceAfterProviClearRef.current = true;
      return false;
    });
  }, [selectedRoom?.id, selectedRoom?.provi_da_solo_enabled]);

  useEffect(() => {
    if (!resetPriceAfterProviClearRef.current || !selectedRoom) return;
    resetPriceAfterProviClearRef.current = false;
    const parsed = parseAdminTotalPriceEur(totalPriceEur);
    const fullTariff = calculateBookingPrice(selectedRoom, durationMinutes);
    let discountedTariff = fullTariff;
    if (selectedRoom.provi_da_solo_discount_eur > 0) {
      discountedTariff = Math.max(
        0,
        fullTariff -
          proviDaSoloDiscountTotalEur(
            selectedRoom.provi_da_solo_discount_eur,
            durationMinutes,
          ),
      );
    }
    const matchedProviDiscount =
      parsed != null && Math.abs(parsed - discountedTariff) < 0.02;
    const matchedFull =
      parsed != null && Math.abs(parsed - fullTariff) < 0.02;
    if (
      parsed == null ||
      totalPriceEur.trim() === "" ||
      matchedProviDiscount ||
      matchedFull
    ) {
      setTotalPriceEur(String(fullTariff));
    }
  }, [durationMinutes, proviDaSolo, selectedRoom, totalPriceEur]);

  const computedPrice = useMemo(() => {
    if (!selectedRoom) return booking.total_price_eur ?? 0;
    let price = calculateBookingPrice(selectedRoom, durationMinutes);
    if (effectiveProviDaSolo && selectedRoom.provi_da_solo_discount_eur > 0) {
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
  }, [selectedRoom, durationMinutes, effectiveProviDaSolo, booking.total_price_eur]);

  const parsedTotalPrice = parseAdminTotalPriceEur(totalPriceEur);
  const priceChanged =
    parsedTotalPrice != null &&
    Math.abs(parsedTotalPrice - (booking.total_price_eur ?? 0)) > 0.009;
  const priceIncrease =
    priceChanged &&
    parsedTotalPrice != null &&
    parsedTotalPrice > (booking.total_price_eur ?? 0);

  useEffect(() => {
    let cancelled = false;

    void supabase
      .from("booking_companion_invites")
      .select("first_name, last_name, email, path, status")
      .eq("booking_id", booking.id)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (!cancelled) setCompanions(data ?? []);
      });

    void listBookingAuditLog(supabase, booking.id)
      .then((entries) => {
        if (!cancelled) setAuditLog(entries);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossibile caricare lo storico.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAudit(false);
      });

    return () => {
      cancelled = true;
    };
  }, [booking.id, supabase]);

  useEffect(() => {
    if (!priceChanged) {
      setSettlementMethod(null);
      return;
    }
    if (!priceIncrease && settlementMethod === "upgrade_gratuito") {
      setSettlementMethod(null);
    }
  }, [priceChanged, priceIncrease, settlementMethod]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    if (parsedTotalPrice == null) {
      setSaving(false);
      setError("Inserisci un importo totale valido.");
      return;
    }

    if (priceChanged && !settlementMethod) {
      setSaving(false);
      setError("Seleziona come saldare la differenza di prezzo.");
      return;
    }

    try {
      const startAt = romeLocalInputToUtcIso(startLocal);
      const endAt = addMinutesIso(startAt, durationMinutes);

      const result = await adminUpdateBooking(supabase, booking.id, {
        roomId,
        startAt,
        endAt,
        notes,
        proviDaSolo: effectiveProviDaSolo,
        totalPriceOverrideEur: parsedTotalPrice,
        settlementMethod: priceChanged ? settlementMethod ?? undefined : undefined,
      });

      if (!result.success) {
        setError(result.errorMessage ?? "Salvataggio non riuscito.");
        return;
      }

      if (booking.status === "confirmed") {
        void requestBookingCalendarSync(booking.id);
      }

      if (sendEmail) {
        void requestBookingConfirmationEmail(booking.id, {
          template: "modified",
          upgradeGratuito: settlementMethod === "upgrade_gratuito",
        });
        setEmailLogRefresh((n) => n + 1);
      }

      setSuccess(
        sendEmail && settlementMethod === "upgrade_gratuito"
          ? "Prenotazione aggiornata. Email di upgrade gratuito inviata (se configurata)."
          : sendEmail
            ? "Prenotazione aggiornata. Email di modifica inviata (se configurata)."
            : "Prenotazione aggiornata.",
      );
      const entries = await listBookingAuditLog(supabase, booking.id);
      setAuditLog(entries);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Salvataggio non riuscito.");
    } finally {
      setSaving(false);
    }
  }

  const memberName = booking.member
    ? `${booking.member.first_name} ${booking.member.last_name}`.trim()
    : "Associato";

  const priceEur = Number(booking.total_price_eur ?? 0);
  const canCollectPayment =
    booking.status !== "cancelled" &&
    paymentStatus !== "paid" &&
    paymentStatus !== "refunded" &&
    Number.isFinite(priceEur) &&
    priceEur > 0;

  const paymentBadgeClass =
    paymentStatus === "paid"
      ? "bg-green-100 text-green-800"
      : paymentStatus === "unpaid" || paymentStatus === "link_sent"
        ? "bg-amber-100 text-amber-900"
        : paymentStatus === "refunded"
          ? "bg-red-100 text-red-800"
          : "bg-neutral-100 text-neutral-700";

  async function handleMarkCashPaid() {
    setPaymentActing("cash");
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/bookings/${encodeURIComponent(booking.id)}/mark-cash-paid`,
        { method: "POST" },
      );
      const payload = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        alreadyPaid?: boolean;
        receiptIssued?: boolean;
        receiptMessage?: string | null;
      };
      if (!res.ok || !payload.success) {
        setError(payload.message ?? "Incasso contanti non riuscito.");
        return;
      }
      setPaymentStatus("paid");
      setPaymentMethod("cash");
      setPaidAt(new Date().toISOString());
      const receiptNote = payload.receiptIssued
        ? " Ricevuta emessa e inviata all'associato."
        : payload.receiptMessage
          ? ` Incasso ok; ricevuta: ${payload.receiptMessage}`
          : "";
      setSuccess(
        (payload.alreadyPaid
          ? "Prenotazione già segnata come pagata."
          : "Incasso contanti registrato.") + receiptNote,
      );
      setEmailLogRefresh((n) => n + 1);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Incasso contanti non riuscito.",
      );
    } finally {
      setPaymentActing(null);
    }
  }

  async function handleSendPaymentLink() {
    setPaymentActing("link");
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/bookings/${encodeURIComponent(booking.id)}/init-payment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sendEmail: true }),
        },
      );
      const payload = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        emailSent?: boolean;
        url?: string;
      };
      if (!res.ok || !payload.success) {
        setError(payload.message ?? "Impossibile creare il link di pagamento.");
        return;
      }
      setPaymentStatus("unpaid");
      setPaymentMethod(null);
      setSuccess(
        payload.emailSent
          ? "Link di pagamento inviato all'associato."
          : payload.message ??
              "Link creato. Controlla l'email o copia il link dal messaggio.",
      );
      setEmailLogRefresh((n) => n + 1);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossibile creare il link di pagamento.",
      );
    } finally {
      setPaymentActing(null);
    }
  }

  return (
    <div className="min-w-0 max-w-full space-y-8">
      <div className="min-w-0 max-w-full rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-neutral-500">Prenotazione</p>
            <h3 className="mt-1 text-xl font-semibold text-[var(--brand)]">
              {booking.room?.name ?? "Sala"}
            </h3>
            <p className="mt-2 text-sm text-neutral-800">
              {formatBookingDateTime(booking.start_at, booking.end_at)}
            </p>
            <p className="mt-1 text-sm text-neutral-600">{memberName}</p>
            {booking.member?.email && (
              <p className="text-xs text-neutral-500">{booking.member.email}</p>
            )}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-700">
              {bookingStatusLabel(booking.status, paymentStatus)}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${paymentBadgeClass}`}
            >
              {bookingPaymentStatusLabel(paymentStatus)}
            </span>
          </div>
        </div>

        <dl className="mt-6 grid min-w-0 max-w-full gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-neutral-500">Prezzo attuale</dt>
            <dd className="font-medium">
              {booking.total_price_eur != null
                ? formatEuro(booking.total_price_eur)
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-500">Metodo pagamento</dt>
            <dd className="font-medium">
              {bookingPaymentMethodLabel(paymentMethod) ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-500">Stato pagamento</dt>
            <dd className="font-medium">
              {bookingPaymentStatusLabel(paymentStatus)}
            </dd>
          </div>
          {paidAt ? (
            <div>
              <dt className="text-neutral-500">Pagata il</dt>
              <dd className="font-medium">
                {new Date(paidAt).toLocaleString("it-IT", {
                  timeZone: "Europe/Rome",
                })}
              </dd>
            </div>
          ) : null}
          {booking.credits_used != null && booking.credits_used > 0 && (
            <div>
              <dt className="text-neutral-500">Crediti addebitati</dt>
              <dd className="font-medium">
                {formatCreditsCount(booking.credits_used)}
              </dd>
            </div>
          )}
          {booking.provi_da_solo && (
            <div>
              <dt className="text-neutral-500">Da solo</dt>
              <dd className="font-medium">Sì</dd>
            </div>
          )}
          {booking.companion_declaration && (
            <div className="sm:col-span-2">
              <dt className="text-neutral-500">Compagni</dt>
              <dd className="font-medium">
                {booking.companion_declaration === "need_quota"
                  ? "Uno o più da iscrivere / quota"
                  : "Tutti in regola (autodichiarazione)"}
              </dd>
              {companions.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-xs text-neutral-600">
                  {companions.map((row) => (
                    <li key={`${row.email}-${row.first_name}`}>
                      {row.first_name} {row.last_name} · {row.email}
                      {row.path === "existing_member"
                        ? " · area associato"
                        : row.path === "enrollment"
                          ? " · iscrizione"
                          : ""}
                      {row.status === "failed" ? " · invio fallito" : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {booking.band?.name && (
            <div>
              <dt className="text-neutral-500">Band</dt>
              <dd className="font-medium">{booking.band.name}</dd>
            </div>
          )}
          <div className="sm:col-span-2">
            <dt className="text-neutral-500">Email al socio</dt>
            <dd className="mt-1">
              <BookingEmailLogPanel
                bookingId={booking.id}
                memberEmail={booking.member?.email}
                refreshKey={emailLogRefresh}
              />
            </dd>
          </div>
          {booking.member_snapshot && booking.member_snapshot.length > 0 && (
            <div className="sm:col-span-2">
              <dt className="text-neutral-500">Membri (snapshot)</dt>
              <dd className="mt-1 font-medium">
                <ul className="list-inside list-disc text-sm text-neutral-800">
                  {booking.member_snapshot.map((member) => (
                    <li key={member.member_id}>
                      {`${member.first_name} ${member.last_name}`.trim()}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>

        {canCollectPayment ? (
          <div className="mt-5 flex min-w-0 max-w-full flex-wrap items-center gap-2 border-t border-neutral-100 pt-4">
            <button
              type="button"
              disabled={paymentActing != null}
              onClick={() => void handleMarkCashPaid()}
              className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
            >
              {paymentActing === "cash" ? "Registrazione…" : "Incasso contanti"}
            </button>
            <button
              type="button"
              disabled={paymentActing != null}
              onClick={() => void handleSendPaymentLink()}
              className="rounded-lg border border-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-60"
            >
              {paymentActing === "link"
                ? "Invio…"
                : "Invia link pagamento"}
            </button>
            <p className="w-full text-xs text-neutral-500 sm:w-auto sm:flex-1">
              Contanti: segna pagata e invia ricevuta. Link: email Nexi
              all&apos;associato.
            </p>
          </div>
        ) : null}

        {error ? (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="mt-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {success}
          </p>
        ) : null}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="max-w-3xl space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
      >
        <h3 className="text-lg font-semibold text-[var(--brand)]">
          Modifica prenotazione
        </h3>

        <div>
          <label htmlFor="roomId" className="block text-sm font-medium text-neutral-700">
            Sala
          </label>
          <select
            id="roomId"
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid min-w-0 max-w-full gap-4 sm:grid-cols-2">
          <div className="min-w-0 max-w-full overflow-x-clip">
            <label
              htmlFor="startAt"
              className="block text-sm font-medium text-neutral-700"
            >
              Inizio (ora locale Roma)
            </label>
            <input
              id="startAt"
              type="datetime-local"
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
              className="mt-1 block box-border w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-2 py-2 text-sm"
              style={{ width: "100%", maxWidth: "100%", minWidth: 0 }}
            />
          </div>
          <div>
            <label
              htmlFor="duration"
              className="block text-sm font-medium text-neutral-700"
            >
              Durata
            </label>
            <select
              id="duration"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            >
              {durationOptions.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatDurationLabel(minutes)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <AdminBookingProviPriceFields
          idPrefix={`detail-${booking.id}`}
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
        />

        <div>
          <label htmlFor="notes" className="block text-sm font-medium text-neutral-700">
            Note interne
          </label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="Note visibili in anagrafica prenotazione"
          />
        </div>

        {priceChanged && (
          <SettlementMethodPicker
            value={settlementMethod}
            onChange={(method) => {
              setSettlementMethod(method);
              if (method === "upgrade_gratuito") setSendEmail(true);
            }}
            originalPaymentMethod={booking.payment_method}
            allowUpgradeGratuito={priceIncrease}
          />
        )}

        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <input
            type="checkbox"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
            className="rounded border-neutral-300"
          />
          Invia email di modifica all&apos;associato
        </label>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {success && (
          <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            {success}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
          >
            {saving ? "Salvataggio…" : "Salva"}
          </button>
        </div>
      </form>

      <section className="max-w-3xl rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-[var(--brand)]">
          Storico modifiche
        </h3>

        {loadingAudit && (
          <p className="mt-4 text-sm text-neutral-500">Caricamento storico…</p>
        )}

        {!loadingAudit && auditLog.length === 0 && (
          <p className="mt-4 text-sm text-neutral-500">
            Nessuna voce nello storico.
          </p>
        )}

        {!loadingAudit && auditLog.length > 0 && (
          <ol className="mt-4 space-y-4 border-l-2 border-neutral-200 pl-4">
            {auditLog.map((entry) => {
              const actorName = entry.actor
                ? `${entry.actor.first_name} ${entry.actor.last_name}`.trim()
                : "Sistema";
              const when = new Date(entry.createdAt).toLocaleString("it-IT", {
                timeZone: "Europe/Rome",
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <li key={entry.id} className="relative">
                  <span className="absolute -left-[1.35rem] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--brand)]" />
                  <p className="text-sm font-medium text-neutral-900">
                    {bookingAuditActionLabel(entry.action)}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {when} · {actorName}
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">
                    {auditSummary(entry)}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
