import type { SupabaseClient } from "@supabase/supabase-js";

import { formatBookingDateTime } from "./bookings";
import { formatEuro } from "./reimbursements";

export type BookingParticipantStatus =
  | "pending_payment"
  | "paid"
  | "waived";

export type BookingParticipantLanding = {
  id: string;
  bookingId: string;
  memberId: string | null;
  email: string;
  firstName: string;
  lastName: string;
  priceEur: number;
  status: BookingParticipantStatus;
  inviteToken: string;
  booking: {
    id: string;
    startAt: string;
    endAt: string;
    status: string;
    bookingKind: string | null;
    hostMemberId: string;
    hostName: string | null;
    roomId: string;
    roomName: string;
  };
};

export type BookingParticipantPaymentUrlOptions = {
  apiBaseUrl?: string;
  accessToken?: string;
};

type BookingParticipantRow = {
  id: string;
  booking_id: string;
  member_id: string | null;
  email: string;
  first_name: string;
  last_name: string;
  price_eur: number;
  status: BookingParticipantStatus;
  invite_token: string;
  bookings: {
    id: string;
    start_at: string;
    end_at: string;
    status: string;
    booking_kind: string | null;
    member_id: string;
    room_id: string;
    rooms: { id: string; name: string } | { id: string; name: string }[] | null;
    members:
      | { first_name: string; last_name: string }
      | { first_name: string; last_name: string }[]
      | null;
  } | null;
};

const PARTICIPANT_SELECT = `
  id,
  booking_id,
  member_id,
  email,
  first_name,
  last_name,
  price_eur,
  status,
  invite_token,
  bookings (
    id,
    start_at,
    end_at,
    status,
    booking_kind,
    member_id,
    room_id,
    rooms ( id, name ),
    members:member_id ( first_name, last_name )
  )
`;

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapParticipantRow(row: BookingParticipantRow): BookingParticipantLanding | null {
  const booking = row.bookings;
  if (!booking) return null;

  const room = firstRelation(booking.rooms);
  const host = firstRelation(booking.members);
  const hostName = host
    ? `${host.first_name} ${host.last_name}`.trim()
    : null;

  return {
    id: row.id,
    bookingId: row.booking_id,
    memberId: row.member_id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    priceEur: row.price_eur,
    status: row.status,
    inviteToken: row.invite_token,
    booking: {
      id: booking.id,
      startAt: booking.start_at,
      endAt: booking.end_at,
      status: booking.status,
      bookingKind: booking.booking_kind,
      hostMemberId: booking.member_id,
      hostName,
      roomId: booking.room_id,
      roomName: room?.name ?? "Sala",
    },
  };
}

export function bookingParticipantStatusLabel(
  status: BookingParticipantStatus,
): string {
  switch (status) {
    case "paid":
      return "Pagato";
    case "waived":
      return "Esente";
    default:
      return "Da pagare";
  }
}

export function bookingParticipantNeedsPayment(
  participant: Pick<BookingParticipantLanding, "status" | "priceEur">,
): boolean {
  return (
    participant.status === "pending_payment" && participant.priceEur > 0.009
  );
}

/** Carica invito partecipante (service role o client con permesso sulla tabella). */
export async function getBookingParticipantByInviteToken(
  client: SupabaseClient,
  token: string,
): Promise<BookingParticipantLanding | null> {
  const normalized = token.trim();
  if (!normalized) return null;

  const { data, error } = await client
    .from("booking_participants")
    .select(PARTICIPANT_SELECT)
    .eq("invite_token", normalized)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return mapParticipantRow(data as unknown as BookingParticipantRow);
}

export function describeBookingParticipantSummary(
  participant: BookingParticipantLanding,
): { when: string; roomLabel: string; amountLabel: string } {
  return {
    when: formatBookingDateTime(
      participant.booking.startAt,
      participant.booking.endAt,
    ),
    roomLabel: participant.booking.roomName,
    amountLabel: formatEuro(participant.priceEur),
  };
}

/**
 * Avvia pagamento Nexi quota partecipante.
 * POST `/api/prenotazioni/participants/{token}/payment` — route Nexi da implementare (fase 3).
 */
export async function requestBookingParticipantPaymentUrl(
  inviteToken: string,
  options?: BookingParticipantPaymentUrlOptions,
): Promise<{ success: boolean; url?: string; message?: string }> {
  const token = inviteToken.trim();
  if (!token) {
    return { success: false, message: "Link invito non valido." };
  }

  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/prenotazioni/participants/${encodeURIComponent(token)}/payment`
    : `/api/prenotazioni/participants/${encodeURIComponent(token)}/payment`;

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
    });

    const data = (await resp.json()) as {
      success?: boolean;
      url?: string;
      message?: string;
    };

    if (resp.status === 404 || resp.status === 501) {
      return {
        success: false,
        message:
          data.message ??
          "Pagamento partecipante non ancora attivo: integrazione Nexi in arrivo.",
      };
    }

    if (!resp.ok || !data.success || !data.url) {
      return {
        success: false,
        message: data.message ?? "Impossibile avviare il pagamento.",
      };
    }

    return { success: true, url: data.url };
  } catch {
    return {
      success: false,
      message: "Impossibile contattare il server di pagamento.",
    };
  }
}