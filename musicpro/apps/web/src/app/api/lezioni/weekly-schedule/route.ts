import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import {
  buildTeacherWeeklyScheduleEmail,
  claimTeacherWeeklyScheduleSend,
  incomingWeekBoundsIfDue,
  isoWeekdayInRome,
  listTeachersForWeeklyScheduleEmail,
  loadTeacherWeekLessons,
  weeklyScheduleGridMinutes,
  hourInRome,
  type Database,
} from "@musicpro/database";

import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";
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

  const url = new URL(request.url);
  const forceMemberId = url.searchParams.get("memberId")?.trim() || "";
  const force = url.searchParams.get("force") === "1" && Boolean(forceMemberId);

  const now = new Date();
  let bounds = incomingWeekBoundsIfDue(now);
  if (!bounds && force) {
    const issueDate = new Date().toLocaleDateString("en-CA", {
      timeZone: "Europe/Rome",
    });
    const addDays = (date: string, days: number) => {
      const [y, m, d] = date.split("-").map(Number);
      return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
    };
  const weekStart =
      isoWeekdayInRome(now) === 7
        ? addDays(issueDate, 1)
        : addDays(issueDate, 1 - isoWeekdayInRome(now));
    bounds = {
      weekStart,
      weekEndInclusive: addDays(weekStart, 6),
      weekEndExclusive: addDays(weekStart, 7),
      issueDate,
    };
  }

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
    const grid = await weeklyScheduleGridMinutes(service);

    let teachers: Awaited<ReturnType<typeof listTeachersForWeeklyScheduleEmail>>;
    if (force) {
      const { data: member, error: memberError } = await service
        .from("members")
        .select("id, first_name, last_name, email")
        .eq("id", forceMemberId)
        .maybeSingle();
      if (memberError || !member?.email?.trim()) {
        return NextResponse.json(
          {
            success: false,
            message: memberError?.message ?? "Docente non trovato o senza email",
          },
          { status: 404 },
        );
      }
      teachers = [
        {
          memberId: member.id,
          email: member.email.trim(),
          firstName: member.first_name,
          lastName: member.last_name,
        },
      ];
    } else {
      teachers = await listTeachersForWeeklyScheduleEmail(service);
    }

    for (const teacher of teachers) {
      const claimed = force
        ? true
        : await claimTeacherWeeklyScheduleSend(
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

        const template = buildTeacherWeeklyScheduleEmail({
          firstName: teacher.firstName,
          lastName: teacher.lastName,
          weekStart: bounds.weekStart,
          weekEndInclusive: bounds.weekEndInclusive,
        });
        const mail = await sendEnrollmentEmail({
          to: [teacher.email],
          subject: template.subject,
          text: template.text,
          html: template.html,
          emailLog: { kind: "teacher_weekly_schedule" },
          attachments: [
            {
              filename: "OrarioSettimanale.pdf",
              content: Buffer.from(pdf.bytes).toString("base64"),
            },
          ],
        });

        if (!mail.sent) {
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