import type { SupabaseClient } from "@supabase/supabase-js";

import type { MemberWithRoles } from "@musicpro/shared";

import type { BookingErrorCode, CreateBookingResult } from "./bookings";
import type { Database } from "./types/database";

export const MUSICA_INSIEME_SUBJECT_SLUG = "musica-di-insieme";

export type BookingKind = "standard" | "provi_da_solo" | "musica_insieme";

export type MusicaInsiemeBookingStatus =
  | "pending_guests"
  | "pending"
  | "pending_approval"
  | "confirmed"
  | "cancelled";

export type MusicaInsiemeCompanionDeclaration = "all_ok" | "need_quota";

export type MusicaInsiemeParticipantInput = {
  firstName: string;
  lastName: string;
  email: string;
  memberId?: string | null;
};

export type CreateMusicaInsiemeBookingParams = {
  roomId: string;
  startAt: string;
  endAt: string;
  bandId?: string | null;
  /** Solo staff: docente host (admin calendario). */
  hostMemberId?: string | null;
  /** Almeno un invitato pagante (RPC richiede nome, cognome, email). */
  participants: MusicaInsiemeParticipantInput[];
};

export type CreateMusicaInsiemeBookingResult = Omit<
  CreateBookingResult,
  "status" | "errorCode"
> & {
  status?: MusicaInsiemeBookingStatus;
  errorCode?: BookingErrorCode | "RPC_NOT_DEPLOYED" | string;
  participantIds?: string[];
};

type MusicaInsiemeClient = SupabaseClient<Database>;

const RPC_NOT_DEPLOYED_IT =
  "La prenotazione Musica di Insieme non è ancora attiva sul server. Riprova tra poco o contatta la segreteria.";

const STAFF_ROLES = new Set(["admin", "segreteria"] as const);

interface CreateMusicaInsiemeBookingRpcResponse {
  success?: boolean;
  booking_id?: string;
  status?: string;
  participant_ids?: string[];
  error_code?: string;
  error_message?: string;
}

/**
 * Split `totalEur` equally across `count` paying participants (cents).
 * The last participant absorbs any remainder after flooring shares.
 */
export function splitBookingPriceAmongParticipants(
  totalEur: number,
  count: number,
): number[] {
  if (count <= 0) {
    return [];
  }
  if (!Number.isFinite(totalEur) || totalEur <= 0) {
    return Array.from({ length: count }, () => 0);
  }

  const totalCents = Math.round(totalEur * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents - baseCents * count;

  const shares: number[] = [];
  for (let i = 0; i < count; i++) {
    const cents = baseCents + (i === count - 1 ? remainder : 0);
    shares.push(Math.round(cents) / 100);
  }
  return shares;
}

export async function memberTeachesSubjectSlug(
  client: MusicaInsiemeClient,
  memberId: string,
  slug: string,
): Promise<boolean> {
  const { data: subject, error: subjectError } = await client
    .from("lesson_subjects")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (subjectError || !subject?.id) {
    return false;
  }

  const { data: link, error: linkError } = await client
    .from("teacher_subjects")
    .select("member_id")
    .eq("member_id", memberId)
    .eq("subject_id", subject.id)
    .maybeSingle();

  return !linkError && link != null;
}

/**
 * Docente titolare Musica di Insieme, oppure staff (admin / segreteria) in delega.
 */
export async function canOpenMusicaInsiemeBooking(
  client: MusicaInsiemeClient,
  member: Pick<MemberWithRoles, "id" | "roles"> | null,
): Promise<boolean> {
  if (!member) {
    return false;
  }

  if (member.roles.some((role) => STAFF_ROLES.has(role as "admin" | "segreteria"))) {
    return true;
  }

  if (!member.roles.includes("docente")) {
    return false;
  }

  return memberTeachesSubjectSlug(
    client,
    member.id,
    MUSICA_INSIEME_SUBJECT_SLUG,
  );
}

function mapRpcTransportError(message: string): CreateMusicaInsiemeBookingResult {
  const lower = message.toLowerCase();
  if (
    lower.includes("could not find the function") ||
    lower.includes("function public.create_musica_insieme_booking") ||
    lower.includes("schema cache")
  ) {
    return {
      success: false,
      errorCode: "RPC_NOT_DEPLOYED",
      errorMessage: RPC_NOT_DEPLOYED_IT,
    };
  }

  return {
    success: false,
    errorCode: "UNKNOWN",
    errorMessage: message || RPC_NOT_DEPLOYED_IT,
  };
}

function normalizeMusicaInsiemeStatus(
  status: string | undefined,
): MusicaInsiemeBookingStatus {
  if (
    status === "pending_guests" ||
    status === "confirmed" ||
    status === "pending" ||
    status === "pending_approval" ||
    status === "cancelled"
  ) {
    return status;
  }
  return "pending_guests";
}

export async function createMusicaInsiemeBooking(
  client: MusicaInsiemeClient,
  params: CreateMusicaInsiemeBookingParams,
): Promise<CreateMusicaInsiemeBookingResult> {
  const participants = params.participants
    .map((row) => ({
      first_name: row.firstName.trim(),
      last_name: row.lastName.trim(),
      email: row.email.trim().toLowerCase(),
      ...(row.memberId ? { member_id: row.memberId } : {}),
    }))
    .filter(
      (row) =>
        row.first_name.length > 0 &&
        row.last_name.length > 0 &&
        row.email.length > 0,
    );

  if (participants.length < 1) {
    return {
      success: false,
      errorCode: "INVALID_PARTICIPANTS",
      errorMessage:
        "Aggiungi almeno un invitato con nome, cognome e email per la ripartizione della quota sala.",
    };
  }

  const hostMemberId = params.hostMemberId?.trim() || null;
  const { data, error } = await client.rpc("create_musica_insieme_booking", {
    p_room_id: params.roomId,
    p_start_at: params.startAt,
    p_end_at: params.endAt,
    p_band_id: params.bandId ?? null,
    p_participants: participants,
    ...(hostMemberId ? { p_host_member_id: hostMemberId } : {}),
  });

  if (error) {
    return mapRpcTransportError(error.message);
  }

  const result = data as CreateMusicaInsiemeBookingRpcResponse | null;

  if (!result?.success) {
    const code = result?.error_code ?? "UNKNOWN";
    return {
      success: false,
      errorCode: code,
      errorMessage:
        result?.error_message ??
        (code === "RPC_NOT_DEPLOYED" ? RPC_NOT_DEPLOYED_IT : "Prenotazione non riuscita."),
    };
  }

  return {
    success: true,
    bookingId: result.booking_id,
    status: normalizeMusicaInsiemeStatus(result.status),
    totalPriceEur: 0,
    requiresApproval: false,
    requiresPayment: false,
    participantIds: result.participant_ids,
  };
}