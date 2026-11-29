import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import {
  claimTeacherWeeklyScheduleSend,
  incomingWeekBoundsIfDue,
  isoWeekdayInRome,
  listTeachersForWeeklyScheduleEmail,
  loadTeacherWeekLessons,
  sendTeacherWeeklyScheduleEmail,
  weeklyScheduleGridMinutes,
  hourInRome,
  type Database,
} from "@musicpro/database";

import { generateTeacherWeeklySchedulePdf } from "@/lib/lezioni/teacher-weekly-schedule-pdf";
import {
  isLessonsModuleEnabled,
  lessonsModuleApiDisabledBody,
} from "@/lib/lessons-module";

function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) return false;
  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${cronSecret}`;
}

export async function GET(request: Request) {
  if (!isLessonsModuleEnabled()) {
    return NextResponse.json(lessonsModuleApiDisabledBody(), { status: 503 });
  }

  if (!isAuthorized(request)) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato" },
      { status: 401 },
    );
  }

  const now = new Date();
  const bounds = incomingWeekBoundsIfDue(now);
  if (!bounds) {
    return NextResponse.json({
      success: true,
      skipped: true,
      reason: "Fuori fascia",
      romeWeekday: isoWeekdayInRome(now),
      romeHour: hourInRome(now),
      sent: 0,
      errors: [],
    });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { success: false, message: "Config Supabase mancante" },
      { status: 500 },
    );
  }

  const service = createClient<Database>(supabaseUrl, serviceKey);
  const errors: string[] = [];
  let sent = 0;
  let skipped = 0;

  try {
    const [teachers, grid] = await Promise.all([
      listTeachersForWeeklyScheduleEmail(service),
      weeklyScheduleGridMinutes(service),
    ]);

    for (const teacher of teachers) {
      const claimed = await claimTeacherWeeklyScheduleSend(
        service,
        teacher.memberId,
        bounds.weekStart,
      );
      if (!claimed) {
        skipped += 1;
        continue;
      }

      try {
        const lessons = await loadTeacherWeekLessons(service, teacher.memberId, {
          weekStart: bounds.weekStart,
          weekEndExclusive: bounds.weekEndExclusive,
        });

        const teacherLabel = `${teacher.lastName} ${teacher.firstName}`.trim();
        const pdf = await generateTeacherWeeklySchedulePdf({
          teacherLabel,
          weekStart: bounds.weekStart,
          weekEndInclusive: bounds.weekEndInclusive,
          issueDate: bounds.issueDate,
          lessons,
          gridOpenMinute: grid.openMinute,
          gridCloseMinute: grid.closeMinute,
        });

        const mail = await sendTeacherWeeklyScheduleEmail(service, {
          to: teacher.email,
          firstName: teacher.firstName,
          lastName: teacher.lastName,
          weekStart: bounds.weekStart,
          weekEndInclusive: bounds.weekEndInclusive,
          pdfBase64: Buffer.from(pdf.bytes).toString("base64"),
          filename: "OrarioSettimanale.pdf",
        });

        if (!mail.ok) {
          errors.push(
            `${teacherLabel}: ${mail.error ?? "Invio email fallito"}`,
          );
          await service
            .from("teacher_weekly_schedule_log")
            .delete()
            .eq("member_id", teacher.memberId)
            .eq("week_start", bounds.weekStart);
          continue;
        }

        sent += 1;
      } catch (err) {
        const label = `${teacher.lastName} ${teacher.firstName}`.trim();
        errors.push(
          `${label}: ${err instanceof Error ? err.message : "Errore PDF/email"}`,
        );
        await service
          .from("teacher_weekly_schedule_log")
          .delete()
          .eq("member_id", teacher.memberId)
          .eq("week_start", bounds.weekStart);
      }
    }

    return NextResponse.json({
      success: errors.length === 0,
      weekStart: bounds.weekStart,
      sent,
      skipped,
      candidates: teachers.length,
      errors,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        sent,
        skipped,
        errors: [
          ...errors,
          err instanceof Error ? err.message : "Job orario settimanale fallito.",
        ],
      },
      { status: 500 },
    );
  }
}