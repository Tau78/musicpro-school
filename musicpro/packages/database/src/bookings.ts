import type {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
  SupabaseClient,
} from "@supabase/supabase-js";

import { listMyBands, type MyBandSummary } from "./bands";
import { listExternalCalendarEventsInRange } from "./external-calendars";
import {
  listRoomOpeningDays,
  listRoomSpecialDays,
  resolveOpeningWindows,
  type OpeningWindow,
} from "./rooms";
import type { Database } from "./types/database";

const AVAILABILITY_CACHE_TTL_MS = 45_000;
const availabilityCache = new Map<
  string,
  { expiresAt: number; data: RoomAvailability }
>();

function availabilityCacheKey(
  roomId: string,
  date: string,
  durationMinutes: number,
  excludeBookingId?: string | null,
): string {
  return `${roomId}|${date}|${durationMinutes}|${excludeBookingId ?? ""}`;
}

export function peekRoomAvailabilityCache(
  roomId: string,
  date: string,
  durationMinutes: number,
  excludeBookingId?: string | null,
): RoomAvailability | null {
  const key = availabilityCacheKey(
    roomId,
    date,
    durationMinutes,
    excludeBookingId,
  );
  const hit = availabilityCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    availabilityCache.delete(key);
    return null;
  }
  return hit.data;
}

export function invalidateRoomAvailabilityCache(roomId?: string) {
  if (!roomId) {
    availabilityCache.clear();
    return;
  }
  const prefix = `${roomId}|`;
  for (const key of availabilityCache.keys()) {
    if (key.startsWith(prefix)) availabilityCache.delete(key);
  }
}

function storeRoomAvailabilityCache(data: RoomAvailability, excludeBookingId?: string | null) {
  const key = availabilityCacheKey(
    data.roomId,
    data.date,
    data.durationMinutes,
    excludeBookingId,
  );
  availabilityCache.set(key, {
    expiresAt: Date.now() + AVAILABILITY_CACHE_TTL_MS,
    data,
  });
}

/** YYYY-MM-DD ± giorni (calendario civile, utile per prefetch). */
export function addBookingCalendarDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

export const BOOKING_TIMEZONE = "Europe/Rome";

/** @deprecated Use room.openHour from DB */
export const SLOT_OPEN_HOUR = 9;
/** @deprecated Use room.closeHour from DB */
export const SLOT_CLOSE_HOUR = 22;
/** @deprecated Use room.defaultDurationMinutes from DB */
export const SLOT_DURATION_MINUTES = 60;

export type BookingStatus =
  | "pending"
  | "pending_guests"
  | "pending_approval"
  | "confirmed"
  | "cancelled";

export type BookingPaymentStatus =
  | "unpaid"
  | "link_sent"
  | "paid"
  | "not_required"
  | "refunded";

export type BookingPaymentMethod = "stripe" | "nexi" | "credits" | "cash";

export type BookingErrorCode =
  | "NOT_AUTHENTICATED"
  | "MEMBER_MISMATCH"
  | "NOT_AUTHORIZED"
  | "QUOTA_NOT_PAID"
  | "INVALID_TIME"
  | "INVALID_DURATION"
  | "ROOM_NOT_FOUND"
  | "SLOT_TAKEN"
  | "TOO_LATE"
  | "NOT_FOUND"
  | "ALREADY_CANCELLED"
  | "CANCEL_TOO_LATE"
  | "MODIFY_TOO_LATE"
  | "PAID_PRICE_CHANGE"
  | "INSUFFICIENT_CREDITS"
  | "INVALID_ACTION"
  | "INVALID_STATUS"
  | "BAND_REQUIRED"
  | "BAND_QUOTA_INCOMPLETE"
  | "NOT_BAND_MEMBER"
  | "BOOKING_LOCKED"
  | "OUTSIDE_HOURS"
  | "SUPERSAAS_SLOT_HELD"
  | "SUPERSAAS_MIRROR_STALE"
  | "UNKNOWN";

export interface BookingMemberSnapshotEntry {
  member_id: string;
  first_name: string;
  last_name: string;
}

export interface Room {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  capacity: number | null;
  is_active: boolean;
  sort_order: number;
  hourly_rate_eur: number;
  slot_granularity_minutes: number;
  default_duration_minutes: number;
  min_duration_minutes: number;
  max_duration_minutes: number;
  open_hour: number;
  close_hour: number;
  open_minute: number;
  close_minute: number;
  google_calendar_color_id?: string | null;
  provi_da_solo_enabled: boolean;
  provi_da_solo_discount_eur: number;
  photo_url?: string | null;
}

export interface ProviScheduleEntry {
  roomId: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  enabled: boolean;
}

export interface BookingSettings {
  autoConfirmMinHours: number;
  approvalMinHours: number;
  cancelMinHours: number;
  modifyMinHours: number;
  /** When true, non-PROVI bookings require a band. Default false (transition period). */
  bandRequired: boolean;
  locked: boolean;
  lockedMessage: string;
  /** Sconto % sul totale sala per ruolo Collaboratore (0–100). */
  collaboratorDiscountPercent: number;
  /** Pending non pagato blocca la sala. Default true. */
  pendingBlocksSlot: boolean;
  /** Ore di blocco del pending non pagato. Default 4. */
  pendingHoldHours: number;
}

export interface Booking {
  id: string;
  room_id: string;
  member_id: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  total_price_eur: number | null;
  duration_minutes: number | null;
  payment_status: BookingPaymentStatus;
  payment_link_url: string | null;
  payment_link_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  title: string | null;
  notes: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  payment_method: BookingPaymentMethod | null;
  credits_held: number;
  credits_used: number | null;
  provi_da_solo?: boolean;
  band_id?: string | null;
  member_snapshot?: BookingMemberSnapshotEntry[] | null;
  /** Microfoni richiesti (0–4). */
  microphone_count?: number;
  /** Autodichiarazione compagni (null se non applicabile). */
  companion_declaration?: "all_ok" | "need_quota" | null;
  google_calendar_event_id?: string | null;
  created_at: string;
  updated_at: string;
}

/** Valori ammessi per il dropdown microfoni (SuperSaaS). */
export const BOOKING_MICROPHONE_COUNTS = [0, 1, 2, 3, 4] as const;

export const BOOKING_MICROPHONE_ZERO_NUDGE_IT =
  "Certo, i cantanti sono sopravvalutati, ma: sei sicuro non ti servano microfoni?";

export const BOOKING_NOTES_MAX_LENGTH = 500;

/** Durate ammesse per il blocco slot del pending non pagato. */
export const PENDING_HOLD_HOUR_OPTIONS = [1, 2, 4, 6, 8, 12, 24] as const;
export type PendingHoldHours = (typeof PENDING_HOLD_HOUR_OPTIONS)[number];

export function normalizePendingHoldHours(value: number): PendingHoldHours {
  return (PENDING_HOLD_HOUR_OPTIONS as readonly number[]).includes(value)
    ? (value as PendingHoldHours)
    : 4;
}
export type BookingMicrophoneCount = (typeof BOOKING_MICROPHONE_COUNTS)[number];

export const BOOKING_MICROPHONE_DEFAULT: BookingMicrophoneCount = 1;

/** Tabellone: non mostrare «0» nella colonna microfoni. */
export function formatBookingMicrophoneBoardValue(
  count: number | null | undefined,
): string {
  const n = count ?? 0;
  return n > 0 ? String(n) : "";
}

export interface BookingWithRoom extends Booking {
  room?: Pick<Room, "id" | "name" | "slug" | "google_calendar_color_id"> | null;
}

export interface AdminBookingListItem extends BookingWithRoom {
  member?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string | null;
    phone: string | null;
  } | null;
  band?: {
    id: string;
    name: string;
  } | null;
}

export interface TimeSlot {
  startAt: string;
  endAt: string;
  label: string;
  available: boolean;
  bookingId?: string;
  status?: BookingStatus;
  priceEur?: number;
  leadTimeCategory?: LeadTimeCategory;
  /** Present when API enriches availability with an active last-minute campaign. */
  lastMinute?: {
    phase: 1 | 2;
    campaignId: string;
    finalPriceEur?: number;
  };
}

export type LeadTimeCategory = "auto" | "approval" | "too_late";

export interface BusyInterval {
  start_at: string;
  end_at: string;
  source?: "booking" | "calendar";
  id?: string;
}

export interface RoomAvailability {
  roomId: string;
  date: string;
  timezone: string;
  durationMinutes: number;
  slots: TimeSlot[];
}

export interface CreateBookingResult {
  success: boolean;
  bookingId?: string;
  status?: BookingStatus;
  totalPriceEur?: number;
  durationMinutes?: number;
  requiresApproval?: boolean;
  requiresPayment?: boolean;
  errorCode?: BookingErrorCode;
  errorMessage?: string;
}

export interface BookingStripeRefundPlan {
  needed?: boolean;
  /** Euro pagati riaccreditati come crediti wallet (non rimborso carta). */
  wallet_credits?: boolean;
  booking_id?: string;
  payment_intent_id?: string;
  amount_cents?: number;
  penalty_cents?: number;
  penalty_percent?: number;
}

export interface CancelBookingResult {
  success: boolean;
  bookingId?: string;
  errorCode?: BookingErrorCode;
  errorMessage?: string;
  /** Crediti trattenuti come penale (annullamento tardivo). */
  creditsPenalty?: number;
  /** Percentuale penale applicata, se disponibile. */
  penaltyPercent?: number;
  /** Crediti restituiti sul saldo dopo la penale. */
  creditsRefunded?: number;
  penaltyApplied?: boolean;
  penaltySkipped?: boolean;
  stripeRefund?: BookingStripeRefundPlan;
}

export interface ReviewBookingResult {
  success: boolean;
  bookingId?: string;
  status?: BookingStatus;
  action?: "approve" | "reject";
  errorCode?: BookingErrorCode;
  errorMessage?: string;
}

export interface ModifyBookingResult {
  success: boolean;
  bookingId?: string;
  startAt?: string;
  endAt?: string;
  durationMinutes?: number;
  totalPriceEur?: number;
  errorCode?: BookingErrorCode;
  errorMessage?: string;
}

export interface UpdateBookingExtrasResult {
  success: boolean;
  bookingId?: string;
  microphoneCount?: number;
  notes?: string | null;
  errorCode?: BookingErrorCode;
  errorMessage?: string;
}

export type AdminBookingFilter =
  | "pending_approval"
  | "upcoming"
  | "past"
  | "cancelled";

/** Page size for admin Prove → Passate («CARICA ALTRO»). */
export const ADMIN_BOOKINGS_PAGE_SIZE = 20;

export type ListAdminBookingsResult = {
  items: AdminBookingListItem[];
  hasMore: boolean;
};

type BookingsClient = SupabaseClient<Database>;

interface CreateBookingSafeResponse {
  success: boolean;
  booking_id?: string;
  status?: BookingStatus;
  total_price_eur?: number;
  duration_minutes?: number;
  requires_approval?: boolean;
  requires_payment?: boolean;
  error_code?: BookingErrorCode;
  error_message?: string;
}

interface CancelBookingSafeResponse {
  success: boolean;
  booking_id?: string;
  error_code?: BookingErrorCode;
  error_message?: string;
  credits_penalty?: number;
  penalty_percent?: number;
  credits_refunded?: number;
  penalty_applied?: boolean;
  penalty_skipped?: boolean;
  stripe_refund?: BookingStripeRefundPlan;
}

interface ReviewBookingSafeResponse {
  success: boolean;
  booking_id?: string;
  status?: BookingStatus;
  action?: string;
  error_code?: BookingErrorCode;
  error_message?: string;
}

interface ModifyBookingSafeResponse {
  success: boolean;
  booking_id?: string;
  start_at?: string;
  end_at?: string;
  duration_minutes?: number;
  total_price_eur?: number;
  error_code?: BookingErrorCode;
  error_message?: string;
}

const BOOKING_ERROR_MESSAGES_IT: Record<BookingErrorCode, string> = {
  NOT_AUTHENTICATED: "Devi effettuare l'accesso per prenotare.",
  MEMBER_MISMATCH: "Puoi prenotare solo per il tuo account.",
  NOT_AUTHORIZED: "Non hai i permessi per prenotare le sale prova.",
  QUOTA_NOT_PAID:
    "Devi aver pagato la quota associativa per prenotare le sale.",
  INVALID_TIME: "L'orario di fine deve essere successivo all'inizio.",
  INVALID_DURATION: "Durata non valida per questa sala.",
  ROOM_NOT_FOUND: "Sala non trovata o non disponibile.",
  SLOT_TAKEN:
    "Ops, qualcuno è stato più veloce di te. Scegli un altro orario.",
  TOO_LATE: "Anticipo insufficiente per prenotare in questo orario.",
  NOT_FOUND: "Prenotazione non trovata.",
  ALREADY_CANCELLED: "Prenotazione già annullata.",
  CANCEL_TOO_LATE:
    "Annullamento non consentito: contatta la segreteria.",
  MODIFY_TOO_LATE:
    "Spostamento non consentito online: contatta la segreteria.",
  PAID_PRICE_CHANGE:
    "La modifica cambierebbe l'importo già pagato. Annulla e riprenota, oppure contatta la segreteria.",
  INSUFFICIENT_CREDITS: "Saldo crediti insufficiente per questa modifica.",
  INVALID_ACTION: "Azione non valida.",
  INVALID_STATUS: "Stato prenotazione non valido per questa operazione.",
  BAND_REQUIRED: "Seleziona una band per questa prenotazione.",
  BAND_QUOTA_INCOMPLETE:
    "Non tutti i membri attivi della band hanno la quota in regola.",
  NOT_BAND_MEMBER: "Non sei membro attivo di questa band.",
  BOOKING_LOCKED: "Le prenotazioni sono temporaneamente chiuse.",
  OUTSIDE_HOURS: "Orario fuori dall'apertura della sala.",
  SUPERSAAS_SLOT_HELD:
    "Questo slot è occupato da una prenotazione SuperSaaS non ancora migrata.",
  SUPERSAAS_MIRROR_STALE:
    "Le sale sono momentaneamente bloccate: lo specchio SuperSaaS non è aggiornato. Riprova tra poco.",
  UNKNOWN: "Si è verificato un errore durante la prenotazione.",
};

const ROOM_SELECT =
  "id, name, slug, description, capacity, is_active, sort_order, hourly_rate_eur, slot_granularity_minutes, default_duration_minutes, min_duration_minutes, max_duration_minutes, open_hour, close_hour, open_minute, close_minute, google_calendar_color_id, provi_da_solo_enabled, provi_da_solo_discount_eur, photo_url";

const BOOKING_SELECT =
  "id, room_id, member_id, start_at, end_at, status, total_price_eur, duration_minutes, payment_status, payment_method, credits_held, credits_used, provi_da_solo, band_id, member_snapshot, microphone_count, companion_declaration, payment_link_url, payment_link_id, stripe_payment_intent_id, paid_at, title, notes, cancelled_at, cancelled_by, google_calendar_event_id, created_at, updated_at";

export function bookingNeedsPayment(booking: Pick<Booking, "status" | "payment_status">): boolean {
  return (
    booking.status === "pending" &&
    (booking.payment_status === "unpaid" || booking.payment_status === "link_sent")
  );
}

/** True se la prenotazione occupa lo slot sala.
 *  Il pending non pagato blocca se l'impostazione è attiva e il hold non è scaduto,
 *  oppure se paymentHoldActive (pagamento Nexi sala ancora in corso o già paid).
 */
export function bookingOccupiesSlot(
  booking: {
    status: BookingStatus;
    payment_status?: BookingPaymentStatus | string | null;
    credits_held?: number | null;
    created_at?: string | null;
  },
  settings?: Pick<BookingSettings, "pendingBlocksSlot" | "pendingHoldHours">,
  nowMs: number = Date.now(),
  paymentHoldActive = false,
): boolean {
  if (booking.status === "cancelled") return false;
  const payment = booking.payment_status ?? "";
  const creditsHeld = booking.credits_held ?? 0;
  const unpaidPending =
    booking.status === "pending" &&
    (payment === "unpaid" || payment === "link_sent") &&
    creditsHeld === 0;
  if (!unpaidPending) return true;

  const blocks = settings?.pendingBlocksSlot ?? true;
  if (!blocks) return false;
  if (!booking.created_at) return true;

  const holdHours = normalizePendingHoldHours(settings?.pendingHoldHours ?? 4);
  const createdMs = new Date(booking.created_at).getTime();
  if (!Number.isFinite(createdMs)) return true;
  if (createdMs + holdHours * 3_600_000 > nowMs) return true;
  return paymentHoldActive;
}

export type ReleaseExpiredPendingResult = {
  count: number;
  bookingIds: string[];
  /** Numero di delete Google Calendar avviati (best-effort). */
  calendarDeletesAttempted: number;
};

function parseReleaseExpiredPendingRpc(data: unknown): {
  count: number;
  bookingIds: string[];
} {
  if (typeof data === "number") {
    return { count: data, bookingIds: [] };
  }
  if (!data || typeof data !== "object") {
    return { count: 0, bookingIds: [] };
  }
  const row = data as { count?: unknown; booking_ids?: unknown };
  const count = typeof row.count === "number" ? row.count : 0;
  const rawIds = row.booking_ids;
  const bookingIds = Array.isArray(rawIds)
    ? rawIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  return { count, bookingIds };
}

async function deleteGoogleCalendarForReleasedBookings(
  bookingIds: string[],
): Promise<number> {
  if (bookingIds.length === 0) return 0;
  const hasServiceSync = Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
  if (!hasServiceSync) return 0;

  await Promise.all(
    bookingIds.map((bookingId) =>
      syncBookingCalendarBestEffort(bookingId, "delete"),
    ),
  );
  return bookingIds.length;
}

/**
 * Annulla pending scaduti e, quando possibile (service role / server), elimina
 * l'evento Google collegato — evita ghost sul calendario condiviso.
 */
export async function releaseExpiredPendingBookings(
  client: BookingsClient,
): Promise<ReleaseExpiredPendingResult> {
  const { data, error } = await client.rpc("release_expired_pending_bookings");
  if (error) {
    throw new Error(
      `Impossibile liberare i pending scaduti: ${error.message}`,
    );
  }
  const parsed = parseReleaseExpiredPendingRpc(data);
  const calendarDeletesAttempted =
    await deleteGoogleCalendarForReleasedBookings(parsed.bookingIds);
  return {
    count: parsed.count,
    bookingIds: parsed.bookingIds,
    calendarDeletesAttempted,
  };
}

export type RequestBookingCreditsPaymentOptions = {
  mode?: "full" | "partial";
  /** Base URL web app (es. EXPO_PUBLIC_WEB_URL) — richiesto fuori dal browser. */
  apiBaseUrl?: string;
  /** Token Supabase per Authorization Bearer (mobile). */
  accessToken?: string;
};

/** Richiede POST /api/prenotazioni/{id}/pay-credits (web o mobile via apiBaseUrl). */
export async function requestBookingCreditsPayment(
  bookingId: string,
  options?: RequestBookingCreditsPaymentOptions,
): Promise<{
  success: boolean;
  action?: "hold" | "debit";
  mode?: "full" | "partial";
  status?: string;
  remainingEur?: number;
  message?: string;
  errorCode?: string;
}> {
  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/prenotazioni/${encodeURIComponent(bookingId)}/pay-credits`
    : `/api/prenotazioni/${encodeURIComponent(bookingId)}/pay-credits`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const resp = await fetch(url, {
    method: "POST",
    credentials: apiBase ? "omit" : "same-origin",
    headers,
    body: JSON.stringify({ mode: options?.mode ?? "full" }),
  });

  const data = (await resp.json()) as {
    success?: boolean;
    action?: "hold" | "debit";
    mode?: "full" | "partial";
    status?: string;
    remainingEur?: number;
    message?: string;
    errorCode?: string;
  };

  if (!resp.ok || !data.success) {
    return {
      success: false,
      message: data.message ?? "Impossibile pagare con crediti.",
      errorCode: data.errorCode,
    };
  }

  return {
    success: true,
    action: data.action,
    mode: data.mode,
    status: data.status,
    remainingEur: data.remainingEur,
  };
}

export type RequestRoomBookingPaymentUrlOptions = {
  /** Base URL web app (es. EXPO_PUBLIC_WEB_URL) — richiesto fuori dal browser. */
  apiBaseUrl?: string;
  /** Token Supabase per Authorization Bearer (mobile). */
  accessToken?: string;
};

/** Richiede POST /api/prenotazioni/{id}/payment (web o mobile via apiBaseUrl). */
export async function requestRoomBookingPaymentUrl(
  bookingId: string,
  options?: RequestRoomBookingPaymentUrlOptions,
): Promise<{ success: boolean; url?: string; message?: string }> {
  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/prenotazioni/${encodeURIComponent(bookingId)}/payment`
    : `/api/prenotazioni/${encodeURIComponent(bookingId)}/payment`;

  const headers: Record<string, string> = {};
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const resp = await fetch(url, {
    method: "POST",
    credentials: apiBase ? "omit" : "same-origin",
    headers,
  });

  const data = (await resp.json()) as {
    success?: boolean;
    url?: string;
    message?: string;
  };

  if (!resp.ok || !data.success || !data.url) {
    return {
      success: false,
      message: data.message ?? "Impossibile avviare il pagamento.",
    };
  }

  return { success: true, url: data.url };
}

export type RequestBookingConfirmationEmailOptions = {
  /** Base URL web app (es. EXPO_PUBLIC_WEB_URL) — richiesto fuori dal browser. */
  apiBaseUrl?: string;
  /** Token Supabase per Authorization Bearer (mobile). */
  accessToken?: string;
  template?: "confirm" | "modified" | "cancelled";
  force?: boolean;
  paymentUrl?: string;
  /** Modifica con differenza abbuonata: email «upgrade gratuito». */
  upgradeGratuito?: boolean;
};

/**
 * Email associato + notifica admin/segreteria.
 * Best-effort: il chiamante non deve bloccare la prenotazione se fallisce.
 */
export type RequestBookingCalendarSyncOptions = {
  /** Base URL web app (es. EXPO_PUBLIC_WEB_URL) — richiesto fuori dal browser. */
  apiBaseUrl?: string;
  /** Token Supabase per Authorization Bearer (mobile). */
  accessToken?: string;
  action?: "upsert" | "delete";
};

/**
 * Scrive o aggiorna subito l'evento su Google Calendar.
 * Non blocca la prenotazione se il trasporto fallisce: il chiamante può ignorare l'esito.
 */
export async function requestBookingCalendarSync(
  bookingId: string,
  options?: RequestBookingCalendarSyncOptions,
): Promise<{ success: boolean; message?: string }> {
  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/bookings/${encodeURIComponent(bookingId)}/calendar-sync`
    : `/api/bookings/${encodeURIComponent(bookingId)}/calendar-sync`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  try {
    const resp = await fetch(url, {
      method: "POST",
      credentials: apiBase ? "omit" : "same-origin",
      headers,
      body: JSON.stringify({ action: options?.action ?? "upsert" }),
    });
    const data = (await resp.json()) as { success?: boolean; message?: string };
    return {
      success: resp.ok && data.success !== false,
      message: data.message,
    };
  } catch {
    return {
      success: false,
      message: "Impossibile aggiornare Google Calendar.",
    };
  }
}

/**
 * Best-effort sync per hold lezione / server: Edge diretto se c’è service role,
 * altrimenti API web (browser o SCHOOL_PUBLIC_URL).
 */
export async function syncBookingCalendarBestEffort(
  bookingId: string,
  action: "upsert" | "delete" = "upsert",
): Promise<void> {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (supabaseUrl && serviceKey) {
    try {
      await fetch(`${supabaseUrl}/functions/v1/booking-calendar-sync`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ booking_id: bookingId, action }),
      });
    } catch {
      // best effort
    }
    return;
  }

  const apiBase = (
    process.env.SCHOOL_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  ).replace(/\/$/, "");
  void requestBookingCalendarSync(bookingId, {
    action,
    apiBaseUrl: apiBase || undefined,
  });
}

export async function requestBookingConfirmationEmail(
  bookingId: string,
  options?: RequestBookingConfirmationEmailOptions,
): Promise<{ success: boolean; message?: string }> {
  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/bookings/${encodeURIComponent(bookingId)}/send-email`
    : `/api/bookings/${encodeURIComponent(bookingId)}/send-email`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  try {
    const resp = await fetch(url, {
      method: "POST",
      credentials: apiBase ? "omit" : "same-origin",
      headers,
      body: JSON.stringify({
        template: options?.template ?? "confirm",
        force: options?.force ?? false,
        payment_url: options?.paymentUrl?.trim() || undefined,
        upgrade_gratuito: options?.upgradeGratuito === true ? true : undefined,
      }),
    });

    const data = (await resp.json()) as {
      success?: boolean;
      message?: string;
    };

    return {
      success: resp.ok && data.success !== false,
      message: data.message,
    };
  } catch {
    return {
      success: false,
      message: "Impossibile inviare l'email di conferma.",
    };
  }
}

export interface BookingPriceOptions {
  /** Sconto cumulativo da fasce durata (€) */
  durationDiscountEur?: number;
  /** Sconto PROVI DA SOLO orario (€/h) */
  proviDaSoloDiscountEur?: number;
  /** Somma addon selezionati (€) */
  addonTotalEur?: number;
  /** Sconto % ruolo Collaboratore (0–100) */
  collaboratorDiscountPercent?: number;
}

/** Totale sconto PROVI DA SOLO: importo orario × ore. */
export function proviDaSoloDiscountTotalEur(
  hourlyDiscountEur: number,
  durationMinutes: number,
): number {
  if (!Number.isFinite(hourlyDiscountEur) || hourlyDiscountEur <= 0) return 0;
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return 0;
  return Math.round(hourlyDiscountEur * (durationMinutes / 60) * 100) / 100;
}

/**
 * Prezzo prenotazione sala.
 *
 * Formula ufficiale:
 * `totale = (tariffa − sconto PROVI DA SOLO) × ore − sconti durata + addon`
 */
export function calculateBookingPrice(
  room: Pick<Room, "hourly_rate_eur">,
  durationMinutes: number,
  options: BookingPriceOptions = {},
): number {
  const base = room.hourly_rate_eur * (durationMinutes / 60);
  const total =
    base -
    (options.durationDiscountEur ?? 0) -
    proviDaSoloDiscountTotalEur(
      options.proviDaSoloDiscountEur ?? 0,
      durationMinutes,
    ) +
    (options.addonTotalEur ?? 0);

  return applyMemberBookingDiscount(
    Math.max(0, total),
    options.collaboratorDiscountPercent ?? 0,
  );
}

/** Sconto collaboratore sul totale già calcolato (0–100%). */
export function applyMemberBookingDiscount(
  priceEur: number,
  percent: number,
): number {
  if (!Number.isFinite(priceEur) || priceEur <= 0) return 0;
  const clipped = Math.max(0, Math.min(100, Number(percent) || 0));
  if (clipped <= 0) return Math.round(priceEur * 100) / 100;
  return Math.round(((priceEur * (100 - clipped)) / 100) * 100) / 100;
}

export function durationOptionsForRoom(
  room: Room,
  currentMinutes?: number,
): number[] {
  const step = 30;
  const options: number[] = [];
  const min = room.min_duration_minutes;
  const start = Math.ceil(min / step) * step;

  for (let minutes = start; minutes <= room.max_duration_minutes; minutes += step) {
    options.push(minutes);
  }

  if (min > 0 && !options.includes(min)) {
    options.unshift(min);
  }

  if (!options.includes(room.default_duration_minutes)) {
    options.push(room.default_duration_minutes);
  }

  if (
    currentMinutes != null &&
    currentMinutes > 0 &&
    !options.includes(currentMinutes)
  ) {
    options.push(currentMinutes);
  }

  options.sort((a, b) => a - b);
  return options;
}

export function formatDurationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? "1 ora" : `${hours} ore`;
  }
  if (minutes % 30 === 0) {
    const text = (minutes / 60).toLocaleString("it-IT", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    return `${text} ore`;
  }
  return `${minutes} min`;
}

export async function getBookingSettings(
  client: BookingsClient,
): Promise<BookingSettings> {
  const keys = [
    "booking_auto_confirm_min_hours",
    "booking_approval_min_hours",
    "booking_cancel_min_hours",
    "booking_modify_min_hours",
    "booking_band_required",
    "booking_locked",
    "booking_locked_message",
    "booking_collaborator_discount_percent",
    "booking_pending_blocks_slot",
    "booking_pending_hold_hours",
  ] as const;

  const { data, error } = await client
    .from("app_settings")
    .select("key, value")
    .in("key", [...keys]);

  if (error) {
    throw new Error(`Impossibile caricare impostazioni prenotazioni: ${error.message}`);
  }

  const map = new Map((data ?? []).map((row) => [row.key, row.value]));

  const bandRequiredRaw = (map.get("booking_band_required") ?? "false").toLowerCase();
  const lockedRaw = (map.get("booking_locked") ?? "false").toLowerCase();
  const pendingBlocksRaw = (
    map.get("booking_pending_blocks_slot") ?? "true"
  ).toLowerCase();

  return {
    autoConfirmMinHours: parseInt(
      map.get("booking_auto_confirm_min_hours") ?? "12",
      10,
    ),
    approvalMinHours: parseInt(
      map.get("booking_approval_min_hours") ?? "6",
      10,
    ),
    cancelMinHours: parseInt(
      map.get("booking_cancel_min_hours") ?? "24",
      10,
    ),
    modifyMinHours: parseInt(
      map.get("booking_modify_min_hours") ?? "12",
      10,
    ),
    bandRequired: ["true", "1", "yes", "on"].includes(bandRequiredRaw),
    locked: ["true", "1", "yes", "on"].includes(lockedRaw),
    lockedMessage:
      map.get("booking_locked_message")?.trim() ||
      "Le prenotazioni sono temporaneamente chiuse. Riprova più tardi o contatta la segreteria.",
    collaboratorDiscountPercent: Math.max(
      0,
      Math.min(
        100,
        parseInt(map.get("booking_collaborator_discount_percent") ?? "20", 10) ||
          0,
      ),
    ),
    pendingBlocksSlot: ["true", "1", "yes", "on"].includes(pendingBlocksRaw),
    pendingHoldHours: normalizePendingHoldHours(
      parseInt(map.get("booking_pending_hold_hours") ?? "4", 10) || 4,
    ),
  };
}

export function getLeadTimeCategory(
  startAt: string,
  settings: BookingSettings,
): LeadTimeCategory {
  const leadHours = (new Date(startAt).getTime() - Date.now()) / 3_600_000;

  if (leadHours < settings.approvalMinHours) return "too_late";
  if (leadHours < settings.autoConfirmMinHours) return "approval";
  return "auto";
}

export function canCancelBooking(
  startAt: string,
  settings: BookingSettings,
): boolean {
  const leadHours = (new Date(startAt).getTime() - Date.now()) / 3_600_000;
  return leadHours >= settings.cancelMinHours;
}

export function canModifyBooking(
  booking: Pick<Booking, "status" | "start_at">,
  settings: BookingSettings,
): boolean {
  if (booking.status === "cancelled") return false;
  const leadHours = (new Date(booking.start_at).getTime() - Date.now()) / 3_600_000;
  return leadHours >= settings.modifyMinHours;
}

const DAY_NAMES_IT = [
  "Domenica",
  "Lunedì",
  "Martedì",
  "Mercoledì",
  "Giovedì",
  "Venerdì",
  "Sabato",
] as const;

export function proviDayLabel(dayOfWeek: number): string {
  return DAY_NAMES_IT[dayOfWeek] ?? `Giorno ${dayOfWeek}`;
}

export function minutesToTimeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function timeLabelToMinutes(value: string): number {
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function roomOpenMinute(room: Pick<Room, "open_hour" | "open_minute">): number {
  return room.open_minute ?? room.open_hour * 60;
}

export function roomCloseMinute(room: Pick<Room, "close_hour" | "close_minute">): number {
  return room.close_minute ?? room.close_hour * 60;
}

/** Clock value for a <input type="time">. Midnight end-of-day (1440) → 00:00. */
export function closeMinuteToTimeInput(closeMinute: number): string {
  if (closeMinute >= 1440) {
    return minutesToTimeLabel(closeMinute - 1440);
  }
  return minutesToTimeLabel(closeMinute);
}

/**
 * 00:00 → midnight (1440). A clock time at or before opening → next day.
 */
export function timeInputToCloseMinute(
  openMinute: number,
  closeLabel: string,
): number {
  const clock = timeLabelToMinutes(closeLabel);
  if (clock === 0) return 1440;
  if (clock <= openMinute) return clock + 1440;
  return clock;
}

export function formatRoomHoursLabel(openMinute: number, closeMinute: number): string {
  const open = minutesToTimeLabel(openMinute);
  if (closeMinute === 1440) return `${open} – 24:00`;
  if (closeMinute > 1440) {
    return `${open} – ${minutesToTimeLabel(closeMinute - 1440)} (+1)`;
  }
  return `${open} – ${minutesToTimeLabel(closeMinute)}`;
}

export function closeMinuteHint(openMinute: number, closeMinute: number): string {
  if (closeMinute === 1440) return "Mezzanotte";
  if (closeMinute > 1440) {
    return `${minutesToTimeLabel(closeMinute - 1440)} del giorno successivo`;
  }
  if (closeMinute <= openMinute) return "Deve essere dopo l'apertura";
  return "Stesso giorno";
}

export function getRomeDayOfWeek(iso: string): number {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: BOOKING_TIMEZONE,
    weekday: "short",
  });
  const weekday = formatter.format(new Date(iso));
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? 0;
}

export function getRomeMinutesFromMidnight(iso: string): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: BOOKING_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(iso));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

export function isSlotInProviSchedule(
  startAt: string,
  endAt: string,
  schedule: ProviScheduleEntry[],
): boolean {
  const dayOfWeek = getRomeDayOfWeek(startAt);
  const startMinute = getRomeMinutesFromMidnight(startAt);
  const endMinute = getRomeMinutesFromMidnight(endAt);

  return schedule.some(
    (entry) =>
      entry.enabled &&
      entry.dayOfWeek === dayOfWeek &&
      startMinute >= entry.startMinute &&
      endMinute <= entry.endMinute,
  );
}

/** Slug sala fittizia per account test — non occupa le sale reali. */
export const SANDBOX_ROOM_SLUG = "sandbox-test";

export async function listRooms(
  client: BookingsClient,
  options?: { includeSandbox?: boolean },
): Promise<Room[]> {
  let query = client
    .from("rooms")
    .select(ROOM_SELECT)
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (!options?.includeSandbox) {
    query = query.neq("slug", SANDBOX_ROOM_SLUG);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Impossibile caricare le sale: ${error.message}`);
  }

  return (data ?? []) as Room[];
}

/** Sale in area lezioni (include {@link SANDBOX_ROOM_SLUG}). */
export async function listRoomsForLessons(
  client: BookingsClient,
): Promise<Room[]> {
  return listRooms(client, { includeSandbox: true });
}

export async function getRoomById(
  client: BookingsClient,
  roomId: string,
): Promise<Room | null> {
  const { data, error } = await client
    .from("rooms")
    .select(ROOM_SELECT)
    .eq("id", roomId)
    .maybeSingle();

  if (error) {
    throw new Error(`Impossibile caricare la sala: ${error.message}`);
  }

  return (data as Room | null) ?? null;
}

function isMissingSupersaasMirrorTable(error: {
  message?: string;
  code?: string;
}): boolean {
  const message = `${error.code ?? ""} ${error.message ?? ""}`;
  return (
    /supersaas_slot_mirrors/i.test(message) &&
    /schema cache|does not exist|Could not find/i.test(message)
  );
}

export async function getRoomAvailability(
  client: BookingsClient,
  roomId: string,
  date: string,
  durationMinutes?: number,
  options?: { excludeBookingId?: string | null; prefetchNeighbors?: boolean },
): Promise<RoomAvailability> {
  const excludeBookingId = options?.excludeBookingId ?? null;
  const released = await releaseExpiredPendingBookings(client);
  if (released.count > 0) invalidateRoomAvailabilityCache(roomId);
  const durationHint = durationMinutes;
  if (durationHint != null) {
    const cached = peekRoomAvailabilityCache(
      roomId,
      date,
      durationHint,
      excludeBookingId,
    );
    if (cached) {
      if (options?.prefetchNeighbors !== false) {
        void prefetchNeighborAvailability(
          client,
          roomId,
          date,
          durationHint,
          excludeBookingId,
        );
      }
      return cached;
    }
  }

  const room = await getRoomById(client, roomId);
  if (!room) {
    throw new Error("Sala non trovata.");
  }

  const duration = durationMinutes ?? room.default_duration_minutes;
  const cachedAfterRoom = peekRoomAvailabilityCache(
    roomId,
    date,
    duration,
    excludeBookingId,
  );
  if (cachedAfterRoom) {
    if (options?.prefetchNeighbors !== false) {
      void prefetchNeighborAvailability(
        client,
        roomId,
        date,
        duration,
        excludeBookingId,
      );
    }
    return cachedAfterRoom;
  }

  const { startUtc, endUtc } = getRomeDayBoundsUtc(date);

  const [settings, bookingsRes, weekly, specials, externalEvents, supersaasImportRes, mirrorsRes] =
    await Promise.all([
      getBookingSettings(client),
      client
        .from("bookings")
        .select(
          "id, start_at, end_at, status, payment_status, credits_held, created_at",
        )
        .eq("room_id", roomId)
        .lt("start_at", endUtc)
        .gt("end_at", startUtc)
        .neq("status", "cancelled"),
      listRoomOpeningDays(client, roomId).catch(() => []),
      listRoomSpecialDays(client, roomId).catch(() => []),
      listExternalCalendarEventsInRange(client, {
        from: startUtc,
        to: endUtc,
        roomId,
      }).catch(() => []),
      client
        .from("app_settings")
        .select("value")
        .eq("key", "supersaas_import_enabled")
        .maybeSingle(),
      client
        .from("supersaas_slot_mirrors")
        .select("external_id, start_at, end_at")
        .eq("room_id", roomId)
        .lt("start_at", endUtc)
        .gt("end_at", startUtc),
    ]);
  const supersaasImportOn = ["1", "true", "yes", "on"].includes(
    String(supersaasImportRes.data?.value ?? "0")
      .trim()
      .toLowerCase(),
  );

  if (bookingsRes.error) {
    throw new Error(
      `Impossibile caricare la disponibilità: ${bookingsRes.error.message}`,
    );
  }

  const candidateBookings = ((bookingsRes.data ?? []) as Array<{
    id: string;
    start_at: string;
    end_at: string;
    status: BookingStatus;
    payment_status?: BookingPaymentStatus | string | null;
    credits_held?: number | null;
    created_at?: string | null;
  }>).filter((booking) => !excludeBookingId || booking.id !== excludeBookingId);

  const nowMs = Date.now();
  const expiredUnpaidIds = candidateBookings
    .filter(
      (booking) =>
        !bookingOccupiesSlot(booking, settings, nowMs) &&
        booking.status === "pending" &&
        (booking.payment_status === "unpaid" ||
          booking.payment_status === "link_sent") &&
        (booking.credits_held ?? 0) === 0,
    )
    .map((booking) => booking.id);

  const paymentHoldIds = new Set<string>();
  if (expiredUnpaidIds.length > 0) {
    const { data: heldIds, error: holdError } = await client.rpc(
      "booking_ids_with_active_room_payment",
      { p_ids: expiredUnpaidIds },
    );
    if (holdError) {
      throw new Error(
        `Impossibile verificare i pagamenti in corso: ${holdError.message}`,
      );
    }
    for (const id of heldIds ?? []) paymentHoldIds.add(id);
  }

  const activeBookings = candidateBookings.filter((booking) =>
    bookingOccupiesSlot(
      booking,
      settings,
      nowMs,
      paymentHoldIds.has(booking.id),
    ),
  );

  if (
    supersaasImportOn &&
    mirrorsRes.error &&
    !isMissingSupersaasMirrorTable(mirrorsRes.error)
  ) {
    throw new Error(
      `Impossibile leggere lo specchio SuperSaaS: ${mirrorsRes.error.message}`,
    );
  }

  const mirrorBusy: BusyInterval[] = (
    !supersaasImportOn || mirrorsRes.error ? [] : (mirrorsRes.data ?? [])
  ).map((row) => ({
    id: `supersaas:${row.external_id}`,
    start_at: row.start_at,
    end_at: row.end_at,
    source: "calendar" as const,
  }));

  const calendarBusy: BusyInterval[] = [
    ...externalEvents
      .filter((event) => event.roomId === roomId)
      .map((event) => ({
        id: event.id,
        start_at: event.startsAt,
        end_at: event.endsAt,
        source: "calendar" as const,
      })),
    ...mirrorBusy,
  ];

  const windows = resolveOpeningWindows(
    date,
    {
      openMinute: roomOpenMinute(room),
      closeMinute: roomCloseMinute(room),
    },
    weekly,
    specials,
  );

  const availability = buildRoomAvailability(
    room,
    date,
    duration,
    activeBookings,
    settings,
    calendarBusy,
    windows,
  );

  storeRoomAvailabilityCache(availability, excludeBookingId);

  if (options?.prefetchNeighbors !== false) {
    void prefetchNeighborAvailability(
      client,
      roomId,
      date,
      duration,
      excludeBookingId,
    );
  }

  return availability;
}

async function prefetchNeighborAvailability(
  client: BookingsClient,
  roomId: string,
  date: string,
  durationMinutes: number,
  excludeBookingId: string | null,
) {
  const neighbors = [
    addBookingCalendarDays(date, -1),
    addBookingCalendarDays(date, 1),
  ];
  await Promise.all(
    neighbors.map(async (neighbor) => {
      if (peekRoomAvailabilityCache(roomId, neighbor, durationMinutes, excludeBookingId)) {
        return;
      }
      try {
        await getRoomAvailability(client, roomId, neighbor, durationMinutes, {
          excludeBookingId,
          prefetchNeighbors: false,
        });
      } catch {
        // prefetch best-effort
      }
    }),
  );
}

export type FetchRoomAvailabilityOptions = {
  /** Base URL web app (es. EXPO_PUBLIC_WEB_URL) — richiesto fuori dal browser. */
  apiBaseUrl?: string;
  /** Token Supabase per Authorization Bearer (mobile). */
  accessToken?: string;
  /** Esclude una prenotazione dal calcolo busy (spostamento stesso slot). */
  excludeBookingId?: string;
};

/** Disponibilità con merge prenotazioni DB + eventi Google Calendar (via API web). */
export async function fetchRoomAvailability(
  roomId: string,
  date: string,
  durationMinutes?: number,
  options?: FetchRoomAvailabilityOptions,
): Promise<RoomAvailability> {
  const params = new URLSearchParams({ roomId, date });
  if (durationMinutes != null) {
    params.set("duration", String(durationMinutes));
  }
  if (options?.excludeBookingId) {
    params.set("excludeBookingId", options.excludeBookingId);
  }

  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/prenotazioni/availability?${params.toString()}`
    : `/api/prenotazioni/availability?${params.toString()}`;

  const headers: Record<string, string> = {};
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const resp = await fetch(url, {
    credentials: apiBase ? "omit" : "same-origin",
    headers,
  });

  const payload = (await resp.json()) as RoomAvailability & {
    message?: string;
  };

  if (!resp.ok) {
    throw new Error(payload.message ?? "Impossibile caricare la disponibilità.");
  }

  return payload;
}

export function mergeBusyIntervals(
  bookings: Array<{
    id: string;
    start_at: string;
    end_at: string;
    status: BookingStatus;
  }>,
  calendarBusy: BusyInterval[],
): Array<{
  id: string;
  start_at: string;
  end_at: string;
  status?: BookingStatus;
}> {
  const merged: Array<{
    id: string;
    start_at: string;
    end_at: string;
    status?: BookingStatus;
  }> = bookings.map((booking) => ({
    id: booking.id,
    start_at: booking.start_at,
    end_at: booking.end_at,
    status: booking.status,
  }));

  for (const busy of calendarBusy) {
    const overlapsExisting = merged.some(
      (item) =>
        item.start_at < busy.end_at &&
        item.end_at > busy.start_at &&
        Math.abs(
          new Date(item.start_at).getTime() - new Date(busy.start_at).getTime(),
        ) < 60_000 &&
        Math.abs(
          new Date(item.end_at).getTime() - new Date(busy.end_at).getTime(),
        ) < 60_000,
    );
    if (overlapsExisting) continue;

    merged.push({
      id: busy.id ?? `cal-${busy.start_at}`,
      start_at: busy.start_at,
      end_at: busy.end_at,
    });
  }

  return merged;
}

export function buildRoomAvailability(
  room: Room,
  date: string,
  durationMinutes: number,
  bookings: Array<{
    id: string;
    start_at: string;
    end_at: string;
    status: BookingStatus;
  }>,
  settings: BookingSettings,
  calendarBusy: BusyInterval[] = [],
  openingWindows?: OpeningWindow[],
): RoomAvailability {
  const merged = mergeBusyIntervals(bookings, calendarBusy);
  const slots = buildSlotsForRoom(
    date,
    room,
    durationMinutes,
    merged,
    settings,
    openingWindows,
  );

  return {
    roomId: room.id,
    date,
    timezone: BOOKING_TIMEZONE,
    durationMinutes,
    slots,
  };
}

export async function listMyBookings(
  client: BookingsClient,
  memberId: string,
  filter: "upcoming" | "past" = "upcoming",
): Promise<BookingWithRoom[]> {
  await releaseExpiredPendingBookings(client);
  const now = new Date().toISOString();

  const baseQuery = () =>
    client
      .from("bookings")
      .select(BOOKING_SELECT)
      .eq("member_id", memberId)
      .neq("status", "cancelled")
      // source=lesson è l'occupazione sala di una lezione, non una prenotazione sala prove.
      .neq("source", "lesson");

  let bookings: Booking[] = [];

  if (filter === "upcoming") {
    const [futureRes, unpaidPastRes] = await Promise.all([
      baseQuery().gte("start_at", now).order("start_at", { ascending: true }),
      // Pending non pagate con inizio già passato: restano pagabili fino al rilascio hold.
      baseQuery()
        .lt("start_at", now)
        .eq("status", "pending")
        .in("payment_status", ["unpaid", "link_sent"])
        .order("start_at", { ascending: true }),
    ]);
    if (futureRes.error) {
      throw new Error(
        `Impossibile caricare le prenotazioni: ${futureRes.error.message}`,
      );
    }
    if (unpaidPastRes.error) {
      throw new Error(
        `Impossibile caricare le prenotazioni: ${unpaidPastRes.error.message}`,
      );
    }
    const byId = new Map<string, Booking>();
    for (const row of [
      ...((futureRes.data ?? []) as Booking[]),
      ...((unpaidPastRes.data ?? []) as Booking[]),
    ]) {
      byId.set(row.id, row);
    }
    bookings = [...byId.values()].sort((a, b) =>
      a.start_at.localeCompare(b.start_at),
    );
  } else {
    const { data, error } = await baseQuery()
      .lt("start_at", now)
      .order("start_at", { ascending: false });
    if (error) {
      throw new Error(`Impossibile caricare le prenotazioni: ${error.message}`);
    }
    bookings = (data ?? []) as Booking[];
  }

  if (bookings.length === 0) {
    return [];
  }

  const roomIds = [...new Set(bookings.map((b) => b.room_id))];
  const { data: rooms, error: roomsError } = await client
    .from("rooms")
    .select("id, name, slug")
    .in("id", roomIds);

  if (roomsError) {
    throw new Error(`Impossibile caricare le sale: ${roomsError.message}`);
  }

  const roomById = new Map(
    (rooms ?? []).map((room) => [room.id, room as Pick<Room, "id" | "name" | "slug">]),
  );

  const withRoom = bookings.map((booking) => ({
    ...booking,
    room: roomById.get(booking.room_id) ?? null,
  }));

  const nowMs = Date.parse(now);
  if (filter === "upcoming") {
    return withRoom.filter(
      (booking) =>
        Date.parse(booking.start_at) >= nowMs || bookingNeedsPayment(booking),
    );
  }

  // Keep unpaid pending out of Storico so they are not duplicated.
  return withRoom.filter((booking) => !bookingNeedsPayment(booking));
}

const MEMORY_HINT_BOOKING_SELECT =
  "room_id, start_at, end_at, duration_minutes, band_id, microphone_count, provi_da_solo, booking_kind, source, status";

export type BookingMemoryLastBookingHint = {
  startAt: string;
  durationMinutes: number;
  preferredTimeRome: string;
  weekdayRome: number;
  weekdayLabelIt: string;
  bandId: string | null;
  microphoneCount: BookingMicrophoneCount | null;
  proviDaSolo: boolean;
};

export type BookingMemoryRoomHint = {
  roomId: string;
  roomName: string;
  bookingCount: number;
  lastBooking: BookingMemoryLastBookingHint;
};

export type GetMemberBookingMemoryHintsOptions = {
  lookbackDays?: number;
  maxRooms?: number;
};

type MemoryHintBookingRow = Pick<
  Booking,
  "room_id" | "start_at" | "end_at" | "duration_minutes" | "band_id"
> & {
  microphone_count: number | null;
  provi_da_solo: boolean | null;
};

function memoryBookingDurationMinutes(row: MemoryHintBookingRow): number {
  if (row.duration_minutes != null && row.duration_minutes > 0) {
    return row.duration_minutes;
  }
  const delta = Date.parse(row.end_at) - Date.parse(row.start_at);
  if (!Number.isFinite(delta) || delta <= 0) return 120;
  return Math.max(30, Math.round(delta / 60_000));
}

function normalizeMemoryMicrophoneCount(
  value: number | null,
): BookingMicrophoneCount | null {
  if (value == null) return null;
  if (BOOKING_MICROPHONE_COUNTS.includes(value as BookingMicrophoneCount)) {
    return value as BookingMicrophoneCount;
  }
  return null;
}

export async function getMemberBookingMemoryHints(
  client: BookingsClient,
  memberId: string,
  opts?: GetMemberBookingMemoryHintsOptions,
): Promise<BookingMemoryRoomHint[]> {
  const lookbackDays = opts?.lookbackDays ?? 365;
  const maxRooms = opts?.maxRooms ?? 3;

  const { data: memberRow, error: memberError } = await client
    .from("members")
    .select("is_test_account")
    .eq("id", memberId)
    .maybeSingle();

  if (memberError) {
    throw new Error(
      `Impossibile verificare l'associato: ${memberError.message}`,
    );
  }
  if (memberRow?.is_test_account) {
    return [];
  }

  const lookbackDate = addBookingCalendarDays(todayInRome(), -lookbackDays);
  const { startUtc: lookbackStartUtc } = getRomeDayBoundsUtc(lookbackDate);

  const { data: bookingRows, error: bookingsError } = await client
    .from("bookings")
    .select(MEMORY_HINT_BOOKING_SELECT)
    .eq("member_id", memberId)
    .eq("status", "confirmed")
    .eq("booking_kind", "standard")
    .in("source", ["booking", "calendar"])
    .gte("start_at", lookbackStartUtc)
    .order("start_at", { ascending: false });

  if (bookingsError) {
    throw new Error(
      `Impossibile caricare lo storico prenotazioni: ${bookingsError.message}`,
    );
  }

  const bookings = (bookingRows ?? []) as MemoryHintBookingRow[];
  if (bookings.length === 0) {
    return [];
  }

  const rooms = await listRooms(client);
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const activeRoomIds = new Set(rooms.map((room) => room.id));

  const byRoom = new Map<
    string,
    { count: number; last: MemoryHintBookingRow }
  >();

  for (const row of bookings) {
    if (!activeRoomIds.has(row.room_id)) continue;
    const existing = byRoom.get(row.room_id);
    if (!existing) {
      byRoom.set(row.room_id, { count: 1, last: row });
      continue;
    }
    existing.count += 1;
  }

  if (byRoom.size === 0) {
    return [];
  }

  const ranked = [...byRoom.entries()]
    .map(([roomId, agg]) => ({
      roomId,
      count: agg.count,
      last: agg.last,
    }))
    .sort(
      (a, b) =>
        b.count - a.count || b.last.start_at.localeCompare(a.last.start_at),
    );

  const frequent = ranked.filter((row) => row.count >= 2);
  const picked =
    frequent.length > 0
      ? frequent.slice(0, maxRooms)
      : ranked[0]
        ? [ranked[0]]
        : [];

  return picked
    .map((row) => {
      const room = roomById.get(row.roomId);
      if (!room) return null;
      const weekdayRome = getRomeDayOfWeek(row.last.start_at);
      return {
        roomId: row.roomId,
        roomName: room.name,
        bookingCount: row.count,
        lastBooking: {
          startAt: row.last.start_at,
          durationMinutes: memoryBookingDurationMinutes(row.last),
          preferredTimeRome: minutesToTimeLabel(
            getRomeMinutesFromMidnight(row.last.start_at),
          ),
          weekdayRome,
          weekdayLabelIt: proviDayLabel(weekdayRome),
          bandId: row.last.band_id ?? null,
          microphoneCount: normalizeMemoryMicrophoneCount(
            row.last.microphone_count,
          ),
          proviDaSolo: Boolean(row.last.provi_da_solo),
        },
      } satisfies BookingMemoryRoomHint;
    })
    .filter((hint): hint is BookingMemoryRoomHint => hint != null);
}

export async function listAdminBookings(
  client: BookingsClient,
  filter: AdminBookingFilter = "pending_approval",
  options?: { offset?: number; limit?: number },
): Promise<ListAdminBookingsResult> {
  await releaseExpiredPendingBookings(client);
  const now = new Date().toISOString();
  const offset = Math.max(0, options?.offset ?? 0);
  const pageSize =
    filter === "past"
      ? Math.max(1, options?.limit ?? ADMIN_BOOKINGS_PAGE_SIZE)
      : undefined;
  // Fetch one extra row to know if «CARICA ALTRO» should show.
  const fetchLimit = pageSize != null ? pageSize + 1 : undefined;

  let query = client
    .from("bookings")
    .select(BOOKING_SELECT)
    // Occupazione sala da lezione → area Scuola, non Prove.
    .neq("source", "lesson");

  if (filter === "pending_approval") {
    query = query
      .eq("status", "pending_approval")
      .order("start_at", { ascending: true });
  } else if (filter === "upcoming") {
    // Solo prove future; in attesa di approvazione resta in «Da approvare».
    query = query
      .gte("start_at", now)
      .neq("status", "cancelled")
      .neq("status", "pending_approval")
      .order("start_at", { ascending: true });
  } else if (filter === "cancelled") {
    query = query
      .eq("status", "cancelled")
      .order("cancelled_at", { ascending: false })
      .limit(200);
  } else {
    // past — prove passate, dalla più recente; annullate → Cestino.
    query = query
      .lt("start_at", now)
      .neq("status", "cancelled")
      .neq("status", "pending_approval")
      .order("start_at", { ascending: false })
      .range(offset, offset + (fetchLimit ?? ADMIN_BOOKINGS_PAGE_SIZE) - 1);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Impossibile caricare le prenotazioni: ${error.message}`);
  }

  const raw = (data ?? []) as Booking[];
  const hasMore = pageSize != null ? raw.length > pageSize : false;
  const bookings = hasMore && pageSize != null ? raw.slice(0, pageSize) : raw;
  if (bookings.length === 0) return { items: [], hasMore: false };

  const roomIds = [...new Set(bookings.map((b) => b.room_id))];
  const memberIds = [...new Set(bookings.map((b) => b.member_id))];

  const [{ data: rooms, error: roomsError }, { data: members, error: membersError }] =
    await Promise.all([
      client
        .from("rooms")
        .select("id, name, slug, google_calendar_color_id")
        .in("id", roomIds),
      client
        .from("members")
        .select("id, first_name, last_name, email, phone")
        .in("id", memberIds),
    ]);

  if (roomsError) {
    throw new Error(`Impossibile caricare le sale: ${roomsError.message}`);
  }
  if (membersError) {
    throw new Error(`Impossibile caricare gli associati: ${membersError.message}`);
  }

  const roomById = new Map(
    (rooms ?? []).map((room) => [
      room.id,
      room as Pick<Room, "id" | "name" | "slug" | "google_calendar_color_id">,
    ]),
  );
  const memberById = new Map((members ?? []).map((m) => [m.id, m]));

  return {
    items: bookings.map((booking) => ({
      ...booking,
      room: roomById.get(booking.room_id) ?? null,
      member: memberById.get(booking.member_id) ?? null,
    })),
    hasMore,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function resolveBookingRangeBound(value: string, label: string): string {
  const trimmed = value.trim();
  if (ISO_DATE_RE.test(trimmed)) {
    return getRomeDayBoundsUtc(trimmed).startUtc;
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) {
    throw new Error(`${label} non è valida.`);
  }
  return new Date(ms).toISOString();
}

export async function listBookingsInRange(
  client: BookingsClient,
  input: { from: string; to: string; roomId?: string },
): Promise<AdminBookingListItem[]> {
  const from = resolveBookingRangeBound(input.from, "La data di inizio");
  const to = resolveBookingRangeBound(input.to, "La data di fine");
  if (from >= to) return [];

  await releaseExpiredPendingBookings(client);

  let query = client
    .from("bookings")
    .select(BOOKING_SELECT)
    .neq("status", "cancelled")
    .gte("start_at", from)
    .lt("start_at", to)
    .order("start_at", { ascending: true });

  if (input.roomId) {
    query = query.eq("room_id", input.roomId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Impossibile caricare le prenotazioni: ${error.message}`);
  }

  const bookings = (data ?? []) as Booking[];
  if (bookings.length === 0) return [];

  const roomIds = [...new Set(bookings.map((b) => b.room_id))];
  const memberIds = [...new Set(bookings.map((b) => b.member_id))];
  const bandIds = [
    ...new Set(
      bookings
        .map((b) => b.band_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const [roomsRes, membersRes, bandsRes] = await Promise.all([
    client
      .from("rooms")
      .select("id, name, slug, google_calendar_color_id")
      .in("id", roomIds),
    client
      .from("members")
      .select("id, first_name, last_name, email, phone")
      .in("id", memberIds),
    bandIds.length > 0
      ? client.from("bands").select("id, name").in("id", bandIds)
      : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
  ]);

  if (roomsRes.error) {
    throw new Error(`Impossibile caricare le sale: ${roomsRes.error.message}`);
  }
  if (membersRes.error) {
    throw new Error(
      `Impossibile caricare gli associati: ${membersRes.error.message}`,
    );
  }
  if (bandsRes.error) {
    throw new Error(`Impossibile caricare le band: ${bandsRes.error.message}`);
  }

  const roomById = new Map(
    (roomsRes.data ?? []).map((room) => [
      room.id,
      room as Pick<Room, "id" | "name" | "slug" | "google_calendar_color_id">,
    ]),
  );
  const memberById = new Map((membersRes.data ?? []).map((m) => [m.id, m]));
  const bandById = new Map((bandsRes.data ?? []).map((b) => [b.id, b]));

  return bookings.map((booking) => ({
    ...booking,
    room: roomById.get(booking.room_id) ?? null,
    member: memberById.get(booking.member_id) ?? null,
    band: booking.band_id ? (bandById.get(booking.band_id) ?? null) : null,
  }));
}

export async function countPendingApprovalBookings(
  client: BookingsClient,
): Promise<number> {
  const { count, error } = await client
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending_approval");

  if (error) {
    throw new Error(`Impossibile contare le prenotazioni: ${error.message}`);
  }

  return count ?? 0;
}

export async function listBookableBands(
  client: BookingsClient,
): Promise<MyBandSummary[]> {
  const bands = await listMyBands(client);
  return bands.filter(
    (band) => band.myStatus === "active" && band.allQuotaOk,
  );
}

export async function createBooking(
  client: BookingsClient,
  params: {
    roomId: string;
    memberId: string;
    startAt: string;
    endAt: string;
    proviDaSolo?: boolean;
    bandId?: string | null;
    notes?: string | null;
    microphoneCount?: number;
  },
): Promise<CreateBookingResult> {
  const micRaw = params.microphoneCount ?? 0;
  const microphoneCount = Math.min(
    4,
    Math.max(0, Number.isFinite(micRaw) ? Math.trunc(micRaw) : 0),
  );

  const { data, error } = await client.rpc("create_booking_safe", {
    p_room_id: params.roomId,
    p_member_id: params.memberId,
    p_start_at: params.startAt,
    p_end_at: params.endAt,
    p_provi_da_solo: params.proviDaSolo ?? false,
    p_band_id: params.bandId ?? null,
    p_notes: params.notes?.trim() || null,
    p_microphone_count: microphoneCount,
  });

  if (error) {
    return mapPostgresError(error);
  }

  const result = data as CreateBookingSafeResponse | null;

  if (!result) {
    return {
      success: false,
      errorCode: "UNKNOWN",
      errorMessage: BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  if (!result.success) {
    const code = result.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  return {
    success: true,
    bookingId: result.booking_id,
    status: result.status,
    totalPriceEur: result.total_price_eur,
    durationMinutes: result.duration_minutes,
    requiresApproval: result.requires_approval,
    requiresPayment: result.requires_payment,
  };
}

export async function confirmCollaboratorBooking(
  client: BookingsClient,
  bookingId: string,
  paymentMethod: "cash" | "nexi" | "credits",
): Promise<CreateBookingResult> {
  const { data, error } = await client.rpc("confirm_collaborator_booking", {
    p_booking_id: bookingId,
    p_payment_method: paymentMethod,
  });

  if (error) {
    return mapPostgresError(error);
  }

  const result = data as {
    success?: boolean;
    booking_id?: string;
    status?: BookingStatus;
    error_code?: BookingErrorCode;
    error_message?: string;
    requires_payment?: boolean;
  } | null;

  if (!result?.success) {
    const code = result?.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  return {
    success: true,
    bookingId: result.booking_id ?? bookingId,
    status: result.status ?? "confirmed",
    requiresApproval: false,
    requiresPayment: result.requires_payment === true,
  };
}

export async function cancelBooking(
  client: BookingsClient,
  bookingId: string,
  options?: { skipPenalty?: boolean },
): Promise<CancelBookingResult> {
  const { data, error } = await client.rpc("cancel_booking_safe", {
    p_booking_id: bookingId,
    p_skip_penalty: options?.skipPenalty ?? false,
  });

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  const result = data as CancelBookingSafeResponse | null;

  if (!result?.success) {
    const code = result?.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  return {
    success: true,
    bookingId: result.booking_id,
    creditsPenalty: result.credits_penalty,
    penaltyPercent: result.penalty_percent,
    creditsRefunded: result.credits_refunded,
    penaltyApplied: result.penalty_applied,
    penaltySkipped: result.penalty_skipped,
    stripeRefund: result.stripe_refund,
  };
}

export async function modifyBooking(
  client: BookingsClient,
  bookingId: string,
  params: {
    startAt: string;
    endAt: string;
    durationMinutes?: number;
  },
): Promise<ModifyBookingResult> {
  const { data, error } = await client.rpc("modify_booking_safe", {
    p_booking_id: bookingId,
    p_start_at: params.startAt,
    p_end_at: params.endAt,
    p_duration_minutes: params.durationMinutes ?? null,
  });

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  const result = data as ModifyBookingSafeResponse | null;

  if (!result?.success) {
    const code = result?.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  return {
    success: true,
    bookingId: result.booking_id,
    startAt: result.start_at,
    endAt: result.end_at,
    durationMinutes: result.duration_minutes,
    totalPriceEur: result.total_price_eur,
  };
}

type UpdateBookingExtrasSafeResponse = {
  success: boolean;
  booking_id?: string;
  microphone_count?: number;
  notes?: string | null;
  error_code?: BookingErrorCode;
  error_message?: string;
};

export async function updateBookingExtras(
  client: BookingsClient,
  bookingId: string,
  params: {
    microphoneCount: number;
    notes?: string | null;
  },
): Promise<UpdateBookingExtrasResult> {
  const micRaw = params.microphoneCount ?? BOOKING_MICROPHONE_DEFAULT;
  const microphoneCount = Math.min(
    4,
    Math.max(0, Number.isFinite(micRaw) ? Math.trunc(micRaw) : 0),
  );
  const notes = params.notes?.trim() || null;

  const { data, error } = await client.rpc("update_booking_extras_safe", {
    p_booking_id: bookingId,
    p_microphone_count: microphoneCount,
    p_notes: notes,
  });

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  const result = data as UpdateBookingExtrasSafeResponse | null;

  if (!result?.success) {
    const code = result?.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  return {
    success: true,
    bookingId: result.booking_id,
    microphoneCount: result.microphone_count,
    notes: result.notes ?? null,
  };
}

export async function reviewBooking(
  client: BookingsClient,
  bookingId: string,
  action: "approve" | "reject",
  notes?: string,
): Promise<ReviewBookingResult> {
  const { data, error } = await client.rpc("review_booking_safe", {
    p_booking_id: bookingId,
    p_action: action,
    p_notes: notes?.trim() || null,
  });

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  const result = data as ReviewBookingSafeResponse | null;

  if (!result?.success) {
    const code = result?.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  return {
    success: true,
    bookingId: result.booking_id,
    status: result.status,
    action: result.action === "reject" ? "reject" : "approve",
  };
}

export type BookingChangePayload = RealtimePostgresChangesPayload<Booking>;

/** Aggiorna un calendario aperto appena una prenotazione viene scritta. */
export function subscribeToBookingChanges(
  client: BookingsClient,
  callback: () => void,
): () => void {
  const channel: RealtimeChannel = client
    .channel(`bookings:calendar:${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "bookings" },
      () => callback(),
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

export function subscribeToBookings(
  client: BookingsClient,
  roomId: string,
  callback: (payload: BookingChangePayload) => void,
): () => void {
  const channel: RealtimeChannel = client
    .channel(`bookings:room:${roomId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "bookings",
        filter: `room_id=eq.${roomId}`,
      },
      callback,
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

function buildSlotsForRoom(
  date: string,
  room: Room,
  durationMinutes: number,
  bookings: Array<{
    id: string;
    start_at: string;
    end_at: string;
    status?: BookingStatus;
  }>,
  settings: BookingSettings,
  openingWindows?: OpeningWindow[],
): TimeSlot[] {
  const slots: TimeSlot[] = [];
  const windows =
    openingWindows ??
    [
      {
        startMinute: roomOpenMinute(room),
        endMinute: roomCloseMinute(room),
      },
    ];
  const priceEur = calculateBookingPrice(room, durationMinutes);

  for (const window of windows) {
    for (
      let startMinutes = window.startMinute;
      startMinutes + durationMinutes <= window.endMinute;
      startMinutes += room.slot_granularity_minutes
    ) {
      const dayOffset = Math.floor(startMinutes / 1440);
      const timeOfDay = startMinutes % 1440;
      const hour = Math.floor(timeOfDay / 60);
      const minute = timeOfDay % 60;
      const slotDate = dayOffset === 0 ? date : addDays(date, dayOffset);
      const startAt = romeLocalToUtcIso(slotDate, hour, minute);
      const endAt = addMinutesIso(startAt, durationMinutes);
      const overlapping = bookings.find(
        (b) => b.start_at < endAt && b.end_at > startAt,
      );
      const leadTimeCategory = getLeadTimeCategory(startAt, settings);
      const available = !overlapping && leadTimeCategory !== "too_late";

      slots.push({
        startAt,
        endAt,
        label: formatSlotRangeLabel(startAt, endAt),
        available,
        bookingId: overlapping?.id,
        status: overlapping?.status,
        priceEur,
        leadTimeCategory,
      });
    }
  }

  return slots;
}

export function getRomeDayBoundsUtc(date: string): {
  startUtc: string;
  endUtc: string;
} {
  return {
    startUtc: romeLocalToUtcIso(date, 0, 0),
    endUtc: romeLocalToUtcIso(addDays(date, 1), 0, 0),
  };
}

function romeLocalToUtcIso(date: string, hour: number, minute: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: BOOKING_TIMEZONE,
    timeZoneName: "shortOffset",
  });

  const parts = formatter.formatToParts(new Date(guess));
  const offsetPart = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";

  const match = offsetPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  let offsetMinutes = 0;

  if (match) {
    const sign = match[1] === "+" ? 1 : -1;
    const hours = Number(match[2]);
    const minutes = Number(match[3] ?? 0);
    offsetMinutes = sign * (hours * 60 + minutes);
  }

  const utcMs = guess - offsetMinutes * 60_000;
  return new Date(utcMs).toISOString();
}

function formatSlotRangeLabel(startAt: string, endAt: string): string {
  const timeFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${timeFmt.format(new Date(startAt))} – ${timeFmt.format(new Date(endAt))}`;
}

function addMinutesIso(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

function mapPostgresError(error: { code?: string; message: string }): CreateBookingResult {
  if (error.code === "23505") {
    return {
      success: false,
      errorCode: "SLOT_TAKEN",
      errorMessage: BOOKING_ERROR_MESSAGES_IT.SLOT_TAKEN,
    };
  }

  const message = error.message ?? "";
  if (message.includes("BOOKING_LOCKED")) {
    return {
      success: false,
      errorCode: "BOOKING_LOCKED",
      errorMessage: BOOKING_ERROR_MESSAGES_IT.BOOKING_LOCKED,
    };
  }
  if (message.includes("OUTSIDE_HOURS")) {
    return {
      success: false,
      errorCode: "OUTSIDE_HOURS",
      errorMessage: BOOKING_ERROR_MESSAGES_IT.OUTSIDE_HOURS,
    };
  }
  if (message.includes("SUPERSAAS_SLOT_HELD")) {
    return {
      success: false,
      errorCode: "SUPERSAAS_SLOT_HELD",
      errorMessage: BOOKING_ERROR_MESSAGES_IT.SUPERSAAS_SLOT_HELD,
    };
  }
  if (message.includes("SUPERSAAS_MIRROR_STALE")) {
    return {
      success: false,
      errorCode: "SUPERSAAS_MIRROR_STALE",
      errorMessage: BOOKING_ERROR_MESSAGES_IT.SUPERSAAS_MIRROR_STALE,
    };
  }

  return {
    success: false,
    errorCode: "UNKNOWN",
    errorMessage: error.message || BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
  };
}

export function formatDateItalian(date: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : date;
  const noonUtc = romeLocalToUtcIso(dateOnly, 12, 0);
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(noonUtc));
}

export function formatBookingDateTime(startAt: string, endAt: string): string {
  const dateFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const timeFmt = new Intl.DateTimeFormat("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  });

  const start = new Date(startAt);
  const end = new Date(endAt);

  return `${dateFmt.format(start)}, ${timeFmt.format(start)} – ${timeFmt.format(end)}`;
}

export function bookingPaymentMethodLabel(
  method: BookingPaymentMethod | string | null | undefined,
): string | null {
  if (!method) return null;

  switch (method) {
    case "stripe":
    case "nexi":
      return "Carta";
    case "credits":
      return "Crediti";
    case "cash":
      return "Contanti in sede";
    default:
      return method;
  }
}

export function bookingPaymentStatusLabel(
  status: BookingPaymentStatus | string | null | undefined,
): string {
  switch (status) {
    case "unpaid":
      return "Non pagata";
    case "link_sent":
      return "Link pagamento inviato";
    case "paid":
      return "Pagata";
    case "not_required":
      return "Pagamento non richiesto";
    case "refunded":
      return "Rimborsata";
    default:
      return status ? String(status) : "Stato pagamento sconosciuto";
  }
}

type BookingCancelPaymentFields = {
  payment_status?: BookingPaymentStatus | string | null;
  payment_method?: BookingPaymentMethod | string | null;
  credits_held?: number | null;
  credits_used?: number | null;
  total_price_eur?: number | null;
  stripe_payment_intent_id?: string | null;
};

function bookingPaidEurRefundable(booking: BookingCancelPaymentFields): boolean {
  const used = Number(booking.credits_used ?? 0);
  const price = Number(booking.total_price_eur ?? 0);
  const status = booking.payment_status ?? "";
  const method = booking.payment_method ?? "";
  const hasPi = Boolean(booking.stripe_payment_intent_id?.trim());
  return (
    (status === "paid" || status === "refunded") &&
    used === 0 &&
    price > 0 &&
    (method === "stripe" || method === "nexi" || hasPi)
  );
}

/** True se cancel_booking_safe muove crediti/wallet (hold, addebito o euro pagati). */
export function bookingHasCancelCreditAdjustment(
  booking: BookingCancelPaymentFields,
): boolean {
  const used = Number(booking.credits_used ?? 0);
  const held = Number(booking.credits_held ?? 0);
  if (booking.payment_method === "credits" && used > 0) return true;
  if (held > 0) return true;
  return bookingPaidEurRefundable(booking);
}

/**
 * True se ha senso «Elimina senza penale»: penale/rimborso euro o crediti
 * addebitati. Hold-only: un solo Elimina (rilascio hold, nessuna penale).
 */
export function bookingAdminCancelSupportsPenaltyWaive(
  booking: BookingCancelPaymentFields,
): boolean {
  const used = Number(booking.credits_used ?? 0);
  const held = Number(booking.credits_held ?? 0);
  const paidLike =
    booking.payment_status === "paid" || booking.payment_status === "refunded";
  const holdOnly =
    held > 0 &&
    !(booking.payment_method === "credits" && used > 0) &&
    !paidLike;
  if (holdOnly) return false;
  if (booking.payment_method === "credits" && used > 0) return true;
  return bookingPaidEurRefundable(booking);
}

/** Righe stato pagamento per conferma annullo admin. */
export function describeBookingPaymentForAdmin(
  booking: BookingCancelPaymentFields & {
    total_price_eur?: number | null;
  },
): string[] {
  const lines: string[] = [];
  const used = Number(booking.credits_used ?? 0);
  const held = Number(booking.credits_held ?? 0);
  const price = Number(booking.total_price_eur ?? 0);

  lines.push(`Stato pagamento: ${bookingPaymentStatusLabel(booking.payment_status)}`);

  const methodLabel = bookingPaymentMethodLabel(booking.payment_method);
  if (methodLabel) {
    lines.push(`Metodo: ${methodLabel}`);
  }

  if (price > 0) {
    const euro = new Intl.NumberFormat("it-IT", {
      style: "currency",
      currency: "EUR",
    }).format(price);
    lines.push(`Totale: ${euro}`);
  }

  if (booking.payment_method === "credits" && used > 0) {
    lines.push(`Crediti addebitati: ${formatCreditsCount(used)}.`);
  } else if (bookingPaidEurRefundable(booking)) {
    lines.push(
      "Pagata con carta: in annullamento l’importo torna come crediti sul saldo.",
    );
  }

  if (held > 0) {
    lines.push(`Crediti riservati: ${formatCreditsCount(held)} (tornano sul saldo).`);
  }

  if (!bookingHasCancelCreditAdjustment(booking)) {
    lines.push("Nessun importo da riaccreditare in annullamento.");
  }

  return lines;
}

export function formatCreditsCount(count: number): string {
  const rounded = Math.round(Number(count) * 100) / 100;
  if (!Number.isFinite(rounded)) return "0 crediti";
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(".", ",");
  return Math.abs(rounded) === 1 ? "1 credito" : `${text} crediti`;
}

export function bookingStatusLabel(
  status: BookingStatus,
  paymentStatus?: BookingPaymentStatus,
): string {
  switch (status) {
    case "confirmed":
      return "Confermata";
    case "pending":
      if (paymentStatus === "paid") return "Confermata";
      if (paymentStatus === "link_sent") return "In attesa pagamento";
      return "In attesa pagamento";
    case "pending_approval":
      return "In attesa approvazione";
    case "pending_guests":
      return "In attesa pagamenti invitati";
    case "cancelled":
      return "Annullata";
    default:
      return status;
  }
}

export function todayInRome(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BOOKING_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Ora locale 0–23 in Europe/Rome (cron Vercel = UTC). */
export function hourInRome(now: Date = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: BOOKING_TIMEZONE,
    hour: "numeric",
    hour12: false,
    hourCycle: "h23",
  }).format(now);
  const n = Number(hour);
  return n === 24 ? 0 : n;
}

export type SettlementMethod =
  | "credits"
  | "cash"
  | "original_method"
  | "upgrade_gratuito";

export interface AdminBookingDetail extends AdminBookingListItem {}

export interface AdminBookingUpdateInput {
  roomId: string;
  startAt: string;
  endAt: string;
  notes?: string | null;
  microphoneCount?: number;
  settlementMethod?: SettlementMethod;
  proviDaSolo?: boolean;
  /** Se valorizzato, la segreteria imposta il totale (non solo la tariffa calcolata). */
  totalPriceOverrideEur?: number | null;
}

export interface AdminBookingUpdateResult {
  success: boolean;
  bookingId?: string;
  totalPriceEur?: number;
  durationMinutes?: number;
  priceChanged?: boolean;
  creditDiff?: number;
  errorCode?: BookingErrorCode | string;
  errorMessage?: string;
}

export interface BookingAuditLogEntry {
  id: string;
  bookingId: string;
  actorMemberId: string | null;
  action: string;
  changes: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
}

interface AdminUpdateBookingSafeResponse {
  success: boolean;
  booking_id?: string;
  total_price_eur?: number;
  duration_minutes?: number;
  price_changed?: boolean;
  credit_diff?: number;
  error_code?: string;
  error_message?: string;
}

type BookingAuditLogRow = {
  id: string;
  booking_id: string;
  actor_member_id: string | null;
  action: string;
  changes: Record<string, unknown> | null;
  created_at: string;
};

const BOOKING_AUDIT_COLUMNS =
  "id, booking_id, actor_member_id, action, changes, created_at";

export async function getAdminBookingById(
  client: BookingsClient,
  bookingId: string,
): Promise<AdminBookingDetail | null> {
  const { data, error } = await client
    .from("bookings")
    .select(BOOKING_SELECT)
    .eq("id", bookingId)
    .maybeSingle();

  if (error) {
    throw new Error(`Impossibile caricare la prenotazione: ${error.message}`);
  }

  if (!data) return null;

  const booking = data as Booking;

  const bandQuery = booking.band_id
    ? client.from("bands").select("id, name").eq("id", booking.band_id).maybeSingle()
    : Promise.resolve({ data: null, error: null });

  const [{ data: room }, { data: member }, { data: band }] = await Promise.all([
    client.from("rooms").select("id, name, slug").eq("id", booking.room_id).maybeSingle(),
    client
      .from("members")
      .select("id, first_name, last_name, email, phone")
      .eq("id", booking.member_id)
      .maybeSingle(),
    bandQuery,
  ]);

  return {
    ...booking,
    room: (room as Pick<Room, "id" | "name" | "slug"> | null) ?? null,
    member: member ?? null,
    band: (band as { id: string; name: string } | null) ?? null,
  };
}

export async function adminUpdateBooking(
  client: BookingsClient,
  bookingId: string,
  input: AdminBookingUpdateInput,
): Promise<AdminBookingUpdateResult> {
  const durationMinutes = Math.round(
    (new Date(input.endAt).getTime() - new Date(input.startAt).getTime()) / 60_000,
  );

  const { data, error } = await client.rpc("admin_update_booking_safe", {
    p_booking_id: bookingId,
    p_room_id: input.roomId,
    p_start_at: input.startAt,
    p_end_at: input.endAt,
    p_duration_minutes: durationMinutes,
    p_notes: input.notes?.trim() || null,
    p_settlement_method: input.settlementMethod ?? null,
    p_provi_da_solo: input.proviDaSolo ?? null,
    p_total_price_override: input.totalPriceOverrideEur ?? null,
  });

  if (error) {
    return {
      success: false,
      errorMessage: error.message,
    };
  }

  const result = data as AdminUpdateBookingSafeResponse | null;

  if (!result?.success) {
    const code = (result?.error_code ?? "UNKNOWN") as BookingErrorCode;
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        BOOKING_ERROR_MESSAGES_IT[code] ??
        BOOKING_ERROR_MESSAGES_IT.UNKNOWN,
    };
  }

  if (input.microphoneCount != null && result.booking_id) {
    const mic = Math.min(
      4,
      Math.max(0, Math.trunc(input.microphoneCount)),
    );
    const { error: micError } = await client
      .from("bookings")
      .update({ microphone_count: mic } as never)
      .eq("id", result.booking_id);
    if (micError) {
      return {
        success: false,
        bookingId: result.booking_id,
        errorMessage: `Prenotazione aggiornata, ma microfoni non salvati: ${micError.message}`,
      };
    }
  }

  return {
    success: true,
    bookingId: result.booking_id,
    totalPriceEur: result.total_price_eur,
    durationMinutes: result.duration_minutes,
    priceChanged: result.price_changed,
    creditDiff: result.credit_diff,
  };
}

export async function listBookingAuditLog(
  client: BookingsClient,
  bookingId: string,
): Promise<BookingAuditLogEntry[]> {
  const { data, error } = await client
    .from("booking_audit_log")
    .select(BOOKING_AUDIT_COLUMNS)
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Impossibile caricare lo storico: ${error.message}`);
  }

  const rows = (data ?? []) as BookingAuditLogRow[];
  if (rows.length === 0) return [];

  const actorIds = [
    ...new Set(
      rows
        .map((row) => row.actor_member_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  let actorById = new Map<
    string,
    { id: string; first_name: string; last_name: string }
  >();

  if (actorIds.length > 0) {
    const { data: actors, error: actorsError } = await client
      .from("members")
      .select("id, first_name, last_name")
      .in("id", actorIds);

    if (actorsError) {
      throw new Error(
        `Impossibile caricare gli autori dello storico: ${actorsError.message}`,
      );
    }

    actorById = new Map((actors ?? []).map((actor) => [actor.id, actor]));
  }

  return rows.map((row) => ({
    id: row.id,
    bookingId: row.booking_id,
    actorMemberId: row.actor_member_id,
    action: row.action,
    changes: row.changes,
    createdAt: row.created_at,
    actor: row.actor_member_id
      ? (actorById.get(row.actor_member_id) ?? null)
      : null,
  }));
}

export type BookingEmailLogEntry = {
  id: string;
  bookingId: string;
  recipientEmail: string;
  subject: string;
  status: "sent" | "failed" | "skipped";
  error: string | null;
  createdAt: string;
};

export function bookingEmailLogStatusLabel(
  status: BookingEmailLogEntry["status"],
): string {
  switch (status) {
    case "sent":
      return "Inviata";
    case "failed":
      return "Fallita";
    case "skipped":
      return "Saltata";
    default:
      return status;
  }
}

export async function listBookingEmailLog(
  client: BookingsClient,
  bookingId: string,
): Promise<BookingEmailLogEntry[]> {
  const { data, error } = await client
    .from("booking_email_log")
    .select("id, booking_id, recipient_email, subject, status, error, created_at")
    .eq("booking_id", bookingId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Impossibile caricare il log email: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    bookingId: row.booking_id,
    recipientEmail: row.recipient_email,
    subject: row.subject,
    status: row.status as BookingEmailLogEntry["status"],
    error: row.error,
    createdAt: row.created_at,
  }));
}

/** Destinatari To da `recipient_email` in log (può essere `a@x.it (cc: b@y.it)`). */
export function parseBookingEmailLogRecipients(recipientEmail: string): string[] {
  const withoutCc = recipientEmail
    .trim()
    .replace(/\s*\(cc:[^)]*\)\s*$/i, "")
    .trim();
  return withoutCc
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

function bookingEmailLogTargetsMember(
  recipientEmail: string,
  member: string,
): boolean {
  if (!member) return false;
  return parseBookingEmailLogRecipients(recipientEmail).includes(member);
}

/** Riga sintetica per admin: ultimo invio al socio (se email nota). */
export function summarizeMemberBookingEmail(
  entries: BookingEmailLogEntry[],
  memberEmail: string | null | undefined,
): {
  tone: "ok" | "warn" | "error" | "none";
  headline: string;
  detail: string | null;
} {
  const member = String(memberEmail ?? "")
    .trim()
    .toLowerCase();
  const memberRows = member
    ? entries.filter((row) =>
        bookingEmailLogTargetsMember(row.recipientEmail, member),
      )
    : entries.filter((row) => !row.subject.startsWith("Nuova prenotazione"));

  if (memberRows.length === 0) {
    return {
      tone: "none",
      headline: "Nessuna email al socio registrata in log",
      detail:
        "Dopo pagamento Nexi o conferma dovrebbe comparire una riga «Inviata». Se manca, controlla SMTP o invii saltati (idempotenza).",
    };
  }

  const last = memberRows[0]!;
  const when = new Date(last.createdAt).toLocaleString("it-IT", {
    timeZone: BOOKING_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  if (last.status === "sent") {
    return {
      tone: "ok",
      headline: "Email al socio inviata",
      detail: `${when} · «${last.subject}» → ${last.recipientEmail}`,
    };
  }

  if (last.status === "failed") {
    return {
      tone: "error",
      headline: "Ultimo invio email al socio fallito",
      detail: `${when} · ${last.error ?? "Errore non specificato"}`,
    };
  }

  return {
    tone: "warn",
    headline: "Ultimo invio email al socio saltato",
    detail: `${when} · ${last.error ?? last.subject}`,
  };
}

export function bookingAuditActionLabel(action: string): string {
  switch (action) {
    case "admin_update":
      return "Modifica admin";
    case "cash_paid":
      return "Incasso contanti";
    default:
      return action;
  }
}

export type MarkRoomBookingCashPaidResult = {
  success: boolean;
  bookingId?: string;
  alreadyPaid?: boolean;
  errorMessage?: string;
};

/**
 * Staff: segna prenotazione sala come pagata in contanti (paid_at + method cash).
 * Non emette la ricevuta — lo fa il chiamante dopo il successo.
 */
export async function markRoomBookingCashPaid(
  client: BookingsClient,
  bookingId: string,
  actorMemberId?: string | null,
): Promise<MarkRoomBookingCashPaidResult> {
  const id = bookingId.trim();
  if (!id) {
    return { success: false, errorMessage: "ID prenotazione mancante." };
  }

  const { data: booking, error } = await client
    .from("bookings")
    .select("id, status, payment_status, payment_method, total_price_eur, paid_at")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return { success: false, errorMessage: error.message };
  }
  if (!booking) {
    return { success: false, errorMessage: "Prenotazione non trovata." };
  }
  if (booking.status === "cancelled") {
    return { success: false, errorMessage: "Prenotazione annullata." };
  }
  if (booking.payment_status === "paid") {
    return { success: true, bookingId: booking.id, alreadyPaid: true };
  }
  if (booking.payment_status === "refunded") {
    return {
      success: false,
      errorMessage: "Prenotazione rimborsata — non si può registrare un incasso.",
    };
  }

  const amount = Number(booking.total_price_eur ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      success: false,
      errorMessage: "Importo non valido per l'incasso contanti.",
    };
  }

  const paidAt = new Date().toISOString();
  const { error: updateError } = await client
    .from("bookings")
    .update({
      status: "confirmed",
      payment_status: "paid",
      payment_method: "cash",
      paid_at: paidAt,
      payment_link_url: null,
      payment_link_id: null,
      updated_at: paidAt,
    } as never)
    .eq("id", id)
    .neq("payment_status", "paid");

  if (updateError) {
    return { success: false, errorMessage: updateError.message };
  }

  await client.from("booking_audit_log").insert({
    booking_id: id,
    actor_member_id: actorMemberId ?? null,
    action: "cash_paid",
    changes: {
      payment_status: { old: booking.payment_status, new: "paid" },
      payment_method: { old: booking.payment_method, new: "cash" },
      paid_at: { old: booking.paid_at, new: paidAt },
    },
  } as never);

  return { success: true, bookingId: id };
}

/** Converte datetime-local (Europe/Rome) in ISO UTC. */
export function romeLocalInputToUtcIso(localValue: string): string {
  const [datePart, timePart] = localValue.split("T");
  if (!datePart || !timePart) {
    throw new Error("Data/ora non valida.");
  }
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: BOOKING_TIMEZONE,
    timeZoneName: "shortOffset",
  });
  const parts = formatter.formatToParts(new Date(guess));
  const offsetPart = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const match = offsetPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  let offsetMinutes = 0;
  if (match) {
    const sign = match[1] === "+" ? 1 : -1;
    offsetMinutes = sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
  }

  return new Date(guess - offsetMinutes * 60_000).toISOString();
}

/** Formato datetime-local da ISO UTC (Europe/Rome). */
export function utcIsoToRomeLocalInput(iso: string): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: BOOKING_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function settlementMethodLabel(method: SettlementMethod): string {
  switch (method) {
    case "credits":
      return "Crediti";
    case "cash":
      return "Contanti";
    case "original_method":
      return "Metodo originale";
    case "upgrade_gratuito":
      return "Upgrade gratuito";
    default:
      return method;
  }
}
