import { NextResponse } from "next/server";

import {
  deleteTeacherGoogleCalendar,
  getTeacherGoogleCalendar,
} from "@musicpro/database";

import { syncTeacherGoogleCalendarLessons } from "@/lib/lezioni/teacher-google-calendar-sync";
import { isTeacherGcalOAuthConfigured } from "@/lib/lezioni/teacher-google-oauth";
import { requireLessonsTeacherApi } from "@/lib/lezioni/require-teacher-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireLessonsTeacherApi(request);
  if ("error" in auth) return auth.error;

  const connection = await getTeacherGoogleCalendar(
    auth.supabase,
    auth.member.id,
  );

  return NextResponse.json({
    success: true,
    configured: isTeacherGcalOAuthConfigured(),
    connection,
  });
}

export async function DELETE(request: Request) {
  const auth = await requireLessonsTeacherApi(request);
  if ("error" in auth) return auth.error;

  const message = await deleteTeacherGoogleCalendar(
    auth.supabase,
    auth.member.id,
  );
  if (message) {
    return NextResponse.json(
      { success: false, message },
      { status: 400 },
    );
  }

  return NextResponse.json({ success: true });
}

export async function POST(request: Request) {
  const auth = await requireLessonsTeacherApi(request);
  if ("error" in auth) return auth.error;

  try {
    const result = await syncTeacherGoogleCalendarLessons(
      auth.supabase,
      auth.member.id,
    );
    return NextResponse.json({ success: true, ...result });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Sincronizzazione fallita.";
    return NextResponse.json(
      { success: false, message },
      { status: 400 },
    );
  }
}