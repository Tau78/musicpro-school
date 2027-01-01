import { OAuth2Client } from "google-auth-library";

import { resolveLessonCalendarTitle, type Database } from "@musicpro/database";

import { readTeacherGcalOAuthEnv } from "@/lib/lezioni/teacher-google-oauth";
import type { SupabaseClient } from "@supabase/supabase-js";

type Db = SupabaseClient<Database>;

async function upsertTeacherLessonEvent(
  accessToken: string,
  calendarId: string,
  lesson: {
    id: string;
    title: string;
    startIso: string;
    endIso: string;
    existingEventId?: string | null;
  },
): Promise<string> {
  const body: Record<string, unknown> = {
    summary: lesson.title,
    description: "MusicPro School — lezione",
    start: { dateTime: lesson.startIso, timeZone: "Europe/Rome" },
    end: { dateTime: lesson.endIso, timeZone: "Europe/Rome" },
    extendedProperties: {
      private: { musicpro_lesson_id: lesson.id },
    },
  };

  const calId = encodeURIComponent(calendarId);

  if (lesson.existingEventId) {
    const eventId = encodeURIComponent(lesson.existingEventId);
    const patch = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${eventId}?sendUpdates=none`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    if (patch.ok) {
      const data = (await patch.json()) as { id?: string };
      if (data.id) return data.id;
    }
    if (patch.status !== 404) {
      const err = (await patch.json()) as { error?: { message?: string } };
      throw new Error(err.error?.message ?? `Calendar PATCH ${patch.status}`);
    }
  }

  const post = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${calId}/events?sendUpdates=none`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  const data = (await post.json()) as {
    id?: string;
    error?: { message?: string };
  };
  if (!post.ok || !data.id) {
    throw new Error(data.error?.message ?? `Calendar POST ${post.status}`);
  }
  return data.id;
}

/** Allinea le lezioni programmate del titolare sul calendario Google primario. */
export async function syncTeacherGoogleCalendarLessons(
  client: Db,
  memberId: string,
): Promise<{ synced: number; errors: number }> {
  const oauth = readTeacherGcalOAuthEnv();
  if (!oauth) {
    return { synced: 0, errors: 0 };
  }

  const { data: link, error: linkError } = await client
    .from("teacher_google_calendars")
    .select("refresh_token, calendar_id")
    .eq("member_id", memberId)
    .maybeSingle();

  if (linkError || !link?.refresh_token) {
    return { synced: 0, errors: 0 };
  }

  const oauth2 = new OAuth2Client(
    oauth.clientId,
    oauth.clientSecret,
    undefined,
  );
  oauth2.setCredentials({ refresh_token: link.refresh_token });
  const { credentials } = await oauth2.refreshAccessToken();
  const accessToken = credentials.access_token;
  if (!accessToken) {
    throw new Error("Token Google non ottenuto dal refresh.");
  }

  const fromIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const toIso = new Date(Date.now() + 120 * 24 * 60 * 60 * 1000).toISOString();

  const { data: courses } = await client
    .from("courses")
    .select("id")
    .eq("titular_member_id", memberId)
    .in("status", ["attivo", "in_pausa"]);

  const courseIds = (courses ?? []).map((row) => row.id);
  if (courseIds.length === 0) {
    return { synced: 0, errors: 0 };
  }

  const { data: lessons, error: lessonsError } = await client
    .from("lessons")
    .select(
      "id, course_id, starts_at, ends_at, placement, cancelled_at, teacher_google_event_id",
    )
    .in("course_id", courseIds)
    .is("cancelled_at", null)
    .gte("starts_at", fromIso)
    .lte("starts_at", toIso)
    .not("starts_at", "is", null)
    .not("ends_at", "is", null);

  if (lessonsError) {
    throw new Error(lessonsError.message);
  }

  let synced = 0;
  let errors = 0;

  for (const lesson of lessons ?? []) {
    if (
      lesson.placement !== "scheduled" &&
      lesson.placement !== "da_recuperare"
    ) {
      continue;
    }
    if (!lesson.starts_at || !lesson.ends_at) continue;

    try {
      const title = await resolveLessonCalendarTitle(client, lesson.course_id);
      const eventId = await upsertTeacherLessonEvent(
        accessToken,
        link.calendar_id,
        {
          id: lesson.id,
          title,
          startIso: lesson.starts_at,
          endIso: lesson.ends_at,
          existingEventId: lesson.teacher_google_event_id,
        },
      );
      if (eventId !== lesson.teacher_google_event_id) {
        await client
          .from("lessons")
          .update({ teacher_google_event_id: eventId })
          .eq("id", lesson.id);
      }
      synced += 1;
    } catch {
      errors += 1;
    }
  }

  return { synced, errors };
}