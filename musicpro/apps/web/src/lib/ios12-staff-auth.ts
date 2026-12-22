import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getCurrentMemberWithRoles,
  getRomeDayBoundsUtc,
  listAppSettings,
  type AdminBookingListItem,
  type CalendarLesson,
  type Database,
} from "@musicpro/database";
import { MemberRole, type MemberWithRoles } from "@musicpro/shared";

import {
  canAccessDocumentiRicevute,
  canAccessDocumentiSubsection,
  type DocumentiSegreteriaFlags,
} from "@/lib/admin/documenti-permissions-core";
import {
  canAccessMemberDesk,
  canDeleteMembers,
  canManageBookings,
  canManageMembers,
  canManageQuotas,
  canManageReimbursements,
  canManageRooms,
  canManageSettings,
  canManageShop,
  canManageStaffUsers,
  canMergeDuplicates,
  isFrontDesk,
} from "@/lib/admin/roles";
import { isLessonsModuleEnabled } from "@/lib/lessons-module";
import { getApiAuthSupabase } from "@/lib/supabase/api-auth";

export type Ios12StaffClient = SupabaseClient<Database>;

export type Ios12StaffAuthOk = {
  supabase: Ios12StaffClient;
  member: MemberWithRoles;
};

export type Ios12StaffDesk = "admin" | "segreteria" | "collaboratore";

const DOCUMENTI_FLAG_KEYS = {
  libro_associati: "documenti_segreteria_libro_associati",
  verbali: "documenti_segreteria_verbali",
  libro_cespiti: "documenti_segreteria_libro_cespiti",
} as const;

const DOCUMENTI_FLAG_DEFAULTS: DocumentiSegreteriaFlags = {
  libro_associati: true,
  verbali: false,
  libro_cespiti: true,
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function ios12StaffError(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

export function isIos12StaffAuth(
  value: Ios12StaffAuthOk | NextResponse,
): value is Ios12StaffAuthOk {
  return !(value instanceof NextResponse);
}

function asStaffClient(supabase: unknown): Ios12StaffClient {
  return supabase as Ios12StaffClient;
}

/** Sessione Bearer JWT o cookie. 401 se manca utente o anagrafica attiva. */
export async function loadIos12StaffSession(
  request: Request,
): Promise<Ios12StaffAuthOk | NextResponse> {
  const { supabase, user } = await getApiAuthSupabase(request);
  if (!supabase || !user) {
    return ios12StaffError("Non autenticato.", 401);
  }

  const client = asStaffClient(supabase);
  const member = await getCurrentMemberWithRoles(client);
  if (!member) {
    return ios12StaffError("Non autenticato.", 401);
  }

  return { supabase: client, member };
}

/** Front desk: admin, segreteria, collaboratore. Docente-only → 403. */
export async function requireIos12Staff(
  request: Request,
): Promise<Ios12StaffAuthOk | NextResponse> {
  const session = await loadIos12StaffSession(request);
  if (!isIos12StaffAuth(session)) return session;
  if (!isFrontDesk(session.member.roles)) {
    return ios12StaffError("Non autorizzato.", 403);
  }
  return session;
}

export function staffDesk(roles: MemberWithRoles["roles"]): Ios12StaffDesk {
  if (roles.includes(MemberRole.Admin)) return "admin";
  if (roles.includes(MemberRole.Segreteria)) return "segreteria";
  return "collaboratore";
}

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value === "") return defaultValue;
  return value === "true" || value === "1";
}

export async function loadIos12DocumentiFlags(
  supabase: Ios12StaffClient,
): Promise<DocumentiSegreteriaFlags> {
  try {
    const settings = await listAppSettings(
      supabase,
      Object.values(DOCUMENTI_FLAG_KEYS),
    );
    const byKey = new Map(settings.map((s) => [s.key, s.value]));
    return {
      libro_associati: parseBool(
        byKey.get(DOCUMENTI_FLAG_KEYS.libro_associati),
        DOCUMENTI_FLAG_DEFAULTS.libro_associati,
      ),
      verbali: parseBool(
        byKey.get(DOCUMENTI_FLAG_KEYS.verbali),
        DOCUMENTI_FLAG_DEFAULTS.verbali,
      ),
      libro_cespiti: parseBool(
        byKey.get(DOCUMENTI_FLAG_KEYS.libro_cespiti),
        DOCUMENTI_FLAG_DEFAULTS.libro_cespiti,
      ),
    };
  } catch {
    return { ...DOCUMENTI_FLAG_DEFAULTS };
  }
}

export function buildIos12StaffCan(
  roles: MemberWithRoles["roles"],
  flags: DocumentiSegreteriaFlags,
) {
  return {
    members: canAccessMemberDesk(roles),
    quotas: canManageQuotas(roles),
    bookings: canManageBookings(roles),
    rooms: canManageRooms(roles),
    shop: canManageShop(roles),
    settings: canManageSettings(roles),
    lessons: canManageMembers(roles) && isLessonsModuleEnabled(),
    deleteMembers: canDeleteMembers(roles),
    staffUsers: canManageStaffUsers(roles),
    mergeDuplicates: canMergeDuplicates(roles),
    reimbursements: canManageReimbursements(roles),
    documentiRicevute: canAccessDocumentiRicevute(roles),
    libroAssociati: canAccessDocumentiSubsection(
      roles,
      "libro_associati",
      flags,
    ),
    libroCespiti: canAccessDocumentiSubsection(roles, "libro_cespiti", flags),
    verbali: canAccessDocumentiSubsection(roles, "verbali", flags),
  };
}

export function isIsoDate(value: string): boolean {
  return ISO_DATE_RE.test(value);
}

export function memberDisplayName(
  firstName?: string | null,
  lastName?: string | null,
): string {
  return [lastName, firstName].filter(Boolean).join(" ").trim();
}

export function mapStaffBooking(booking: AdminBookingListItem) {
  const memberName = booking.member
    ? memberDisplayName(booking.member.first_name, booking.member.last_name)
    : "";
  return {
    id: booking.id,
    roomId: booking.room_id,
    memberId: booking.member_id,
    startAt: booking.start_at,
    endAt: booking.end_at,
    status: booking.status,
    paymentStatus: booking.payment_status,
    paymentMethod: booking.payment_method,
    totalPriceEur: booking.total_price_eur,
    notes: booking.notes,
    roomName: booking.room?.name ?? null,
    firstName: booking.member?.first_name ?? null,
    lastName: booking.member?.last_name ?? null,
    memberName: memberName || null,
    memberPhone: booking.member?.phone ?? null,
    memberEmail: booking.member?.email ?? null,
  };
}

export function mapTodayLesson(lesson: CalendarLesson) {
  const students = lesson.studentNames.filter(Boolean);
  const title =
    students.length > 0
      ? `${lesson.courseName} · ${students.join(", ")}`
      : lesson.courseName;
  const titularName = memberDisplayName(
    lesson.titularFirstName,
    lesson.titularLastName,
  );
  return {
    id: lesson.id,
    courseId: lesson.courseId,
    title,
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
    roomName: lesson.roomName,
    hasAttendance: lesson.hasAttendance,
    titularName: titularName || null,
    studentNames: lesson.studentNames,
  };
}

const STAFF_DAY_BOOKING_SELECT =
  "id, room_id, member_id, start_at, end_at, status, total_price_eur, duration_minutes, payment_status, payment_method, credits_held, credits_used, provi_da_solo, band_id, member_snapshot, microphone_count, companion_declaration, payment_link_url, payment_link_id, stripe_payment_intent_id, paid_at, title, notes, cancelled_at, cancelled_by, google_calendar_event_id, created_at, updated_at";

/** Prenotazioni sala (non lezioni) del giorno Roma, unpaid/pending inclusi. */
export async function listStaffDayBookings(
  supabase: Ios12StaffClient,
  date: string,
): Promise<AdminBookingListItem[]> {
  const { startUtc, endUtc } = getRomeDayBoundsUtc(date);

  const { data, error } = await supabase
    .from("bookings")
    .select(STAFF_DAY_BOOKING_SELECT)
    .neq("source", "lesson")
    .neq("status", "cancelled")
    .gte("start_at", startUtc)
    .lt("start_at", endUtc)
    .order("start_at", { ascending: true });

  if (error) {
    throw new Error(`Impossibile caricare le prenotazioni: ${error.message}`);
  }

  const bookings = (data ?? []) as AdminBookingListItem[];
  if (bookings.length === 0) return [];

  const roomIds = [...new Set(bookings.map((b) => b.room_id))];
  const memberIds = [...new Set(bookings.map((b) => b.member_id))];

  const [{ data: rooms, error: roomsError }, { data: members, error: membersError }] =
    await Promise.all([
      supabase.from("rooms").select("id, name, slug, google_calendar_color_id").in("id", roomIds),
      supabase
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

  const roomById = new Map((rooms ?? []).map((room) => [room.id, room]));
  const memberById = new Map((members ?? []).map((m) => [m.id, m]));

  return bookings.map((booking) => ({
    ...booking,
    room: roomById.get(booking.room_id) ?? null,
    member: memberById.get(booking.member_id) ?? null,
  }));
}
