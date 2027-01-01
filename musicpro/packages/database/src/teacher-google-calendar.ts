import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./types/database";

export type TeacherGoogleCalendarConnection = {
  googleEmail: string | null;
  calendarId: string;
  connectedAt: string;
};

type TeacherGoogleCalendarClient = SupabaseClient<Database>;

export async function getTeacherGoogleCalendar(
  client: TeacherGoogleCalendarClient,
  memberId: string,
): Promise<TeacherGoogleCalendarConnection | null> {
  const { data, error } = await client
    .from("teacher_google_calendars")
    .select("google_email, calendar_id, connected_at")
    .eq("member_id", memberId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    googleEmail: data.google_email,
    calendarId: data.calendar_id,
    connectedAt: data.connected_at,
  };
}

export async function upsertTeacherGoogleCalendar(
  client: TeacherGoogleCalendarClient,
  input: {
    memberId: string;
    refreshToken: string;
    googleEmail?: string | null;
    calendarId?: string;
  },
): Promise<string | null> {
  const { error } = await client
    .from("teacher_google_calendars")
    .upsert(
      {
        member_id: input.memberId,
        refresh_token: input.refreshToken,
        google_email: input.googleEmail?.trim() || null,
        calendar_id: input.calendarId?.trim() || "primary",
      },
      { onConflict: "member_id" },
    );

  return error?.message ?? null;
}

export async function deleteTeacherGoogleCalendar(
  client: TeacherGoogleCalendarClient,
  memberId: string,
): Promise<string | null> {
  const { error } = await client
    .from("teacher_google_calendars")
    .delete()
    .eq("member_id", memberId);

  return error?.message ?? null;
}