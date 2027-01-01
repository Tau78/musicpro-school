import { NextResponse } from "next/server";

import {
  readTeacherGcalOAuthEnv,
  signTeacherGcalState,
  teacherGcalOAuthRedirectUri,
  TEACHER_GCAL_SCOPES,
} from "@/lib/lezioni/teacher-google-oauth";
import { requireLessonsTeacherApi } from "@/lib/lezioni/require-teacher-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireLessonsTeacherApi(request);
  if ("error" in auth) return auth.error;

  const oauth = readTeacherGcalOAuthEnv();
  if (!oauth) {
    return NextResponse.redirect(
      new URL(
        "/lezioni/impostazioni?tab=calendario&gcal=unconfigured",
        request.url,
      ),
    );
  }

  const state = signTeacherGcalState(auth.member.id);
  const redirectUri = teacherGcalOAuthRedirectUri();
  const params = new URLSearchParams({
    client_id: oauth.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: TEACHER_GCAL_SCOPES,
    access_type: "offline",
    prompt: "consent",
    state,
    include_granted_scopes: "true",
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
}