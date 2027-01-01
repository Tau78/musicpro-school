import { NextResponse } from "next/server";

import { upsertTeacherGoogleCalendar } from "@musicpro/database";

import { syncTeacherGoogleCalendarLessons } from "@/lib/lezioni/teacher-google-calendar-sync";
import {
  readTeacherGcalOAuthEnv,
  teacherGcalOAuthRedirectUri,
  verifyTeacherGcalState,
} from "@/lib/lezioni/teacher-google-oauth";
import { requireLessonsTeacherApi } from "@/lib/lezioni/require-teacher-api";

export const dynamic = "force-dynamic";

function settingsRedirect(
  request: Request,
  query: Record<string, string>,
): NextResponse {
  const url = new URL("/lezioni/impostazioni", request.url);
  url.searchParams.set("tab", "calendario");
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, value);
  }
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const auth = await requireLessonsTeacherApi(request);
  if ("error" in auth) return auth.error;

  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) {
    return settingsRedirect(request, {
      gcal: error === "access_denied" ? "denied" : "error",
    });
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim() ?? "";
  if (!code || !verifyTeacherGcalState(state, auth.member.id)) {
    return settingsRedirect(request, { gcal: "error" });
  }

  const oauth = readTeacherGcalOAuthEnv();
  if (!oauth) {
    return settingsRedirect(request, { gcal: "unconfigured" });
  }

  const redirectUri = teacherGcalOAuthRedirectUri();
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: oauth.clientId,
      client_secret: oauth.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  const tokenData = (await tokenRes.json()) as {
    refresh_token?: string;
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokenData.refresh_token) {
    return settingsRedirect(request, { gcal: "error" });
  }

  let googleEmail: string | null = null;
  if (tokenData.access_token) {
    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      },
    );
    if (profileRes.ok) {
      const profile = (await profileRes.json()) as { email?: string };
      googleEmail = profile.email?.trim() || null;
    }
  }

  const saveError = await upsertTeacherGoogleCalendar(auth.supabase, {
    memberId: auth.member.id,
    refreshToken: tokenData.refresh_token,
    googleEmail,
    calendarId: "primary",
  });

  if (saveError) {
    return settingsRedirect(request, { gcal: "error" });
  }

  try {
    await syncTeacherGoogleCalendarLessons(auth.supabase, auth.member.id);
  } catch {
    // Collegamento salvato; sync può essere ritentato.
  }

  return settingsRedirect(request, { gcal: "connected" });
}