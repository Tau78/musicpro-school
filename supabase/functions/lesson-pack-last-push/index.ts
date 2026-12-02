import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const PUSH_KIND = "last_lesson";
function isExpoToken(token: string): boolean {
  return (
    token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[")
  );
}

function packStatus(balance: number): "last_lesson" | null {
  if (balance !== 1) return null;
  return "last_lesson";
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false }), { status: 405 });
  }

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, reason: "config" }), {
      status: 500,
    });
  }

  let body: { lessonId?: string; consumedMemberIds?: string[] };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return new Response(JSON.stringify({ ok: false, reason: "bad_json" }), {
      status: 400,
    });
  }

  const lessonId = String(body.lessonId ?? "").trim();
  const memberIds = (body.consumedMemberIds ?? [])
    .map((id) => String(id ?? "").trim())
    .filter(Boolean);
  if (!lessonId || memberIds.length === 0) {
    return new Response(JSON.stringify({ ok: true, skipped: true }), {
      status: 200,
    });
  }

  const admin = createClient(url, serviceKey);

  const { data: lesson } = await admin
    .from("lessons")
    .select("course_id")
    .eq("id", lessonId)
    .maybeSingle();
  if (!lesson?.course_id) {
    return new Response(JSON.stringify({ ok: true, skipped: true }), {
      status: 200,
    });
  }

  const { data: course } = await admin
    .from("courses")
    .select("name")
    .eq("id", lesson.course_id)
    .maybeSingle();
  const courseName = course?.name?.trim() || "Corso";

  let sent = 0;

  for (const memberId of memberIds) {
    const { data: enrollment } = await admin
      .from("course_enrollments")
      .select("id")
      .eq("course_id", lesson.course_id)
      .eq("member_id", memberId)
      .is("left_at", null)
      .maybeSingle();
    if (!enrollment?.id) continue;

    const { data: ledger } = await admin
      .from("lesson_credit_ledger")
      .select("delta")
      .eq("course_enrollment_id", enrollment.id);
    const balance = (ledger ?? []).reduce((sum, row) => sum + (row.delta ?? 0), 0);
    if (packStatus(balance) !== "last_lesson") continue;

    const { data: already } = await admin
      .from("lesson_pack_push_sent")
      .select("course_enrollment_id")
      .eq("course_enrollment_id", enrollment.id)
      .eq("kind", PUSH_KIND)
      .maybeSingle();
    if (already) continue;

    const { data: tutors } = await admin
      .from("tutor_links")
      .select("tutor_member_id")
      .eq("ward_member_id", memberId);
    const targetIds = [
      memberId,
      ...(tutors ?? []).map((row) => row.tutor_member_id),
    ];

    const { data: tokenRows } = await admin
      .from("member_expo_push_tokens")
      .select("expo_push_token")
      .in("member_id", targetIds);

    const tokens = (tokenRows ?? [])
      .map((row) => row.expo_push_token)
      .filter((t) => isExpoToken(t));
    if (tokens.length === 0) continue;

    const messages = tokens.map((to) => ({
      to,
      title: "Ultima lezione del pacchetto",
      body: `${courseName}: resta 1 lezione. Puoi rinnovare in anticipo dall'app.`,
      sound: "default",
      data: { screen: "rette", enrollmentId: enrollment.id },
    }));

    try {
      await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(messages),
      });
    } catch {
      continue;
    }

    await admin.from("lesson_pack_push_sent").insert({
      course_enrollment_id: enrollment.id,
      kind: PUSH_KIND,
    });
    sent += 1;
  }

  return new Response(JSON.stringify({ ok: true, sent }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});