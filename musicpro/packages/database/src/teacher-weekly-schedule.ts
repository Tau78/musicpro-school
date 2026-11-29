import type { SupabaseClient } from "@supabase/supabase-js";

import { hourInRome, todayInRome } from "./bookings";
import type { CalendarLesson } from "./lessons-calendar";
import { listLessonsInRange } from "./lessons-calendar";
import { getLessonSchoolSettings } from "./lessons-settings";
import { sendSingleEmail } from "./messaging";
import {
  SCHOOL_APP_URL,
  schoolEmailBodyFromText,
  schoolEmailTextFooter,
  wrapSchoolEmail,
} from "@musicpro/shared";

import type { Database } from "./types/database";

type WeeklyClient = SupabaseClient<Database>;

const ROME = "Europe/Rome";
/** Target 17:00 Rome; 18 ammesso in estate (cron Hobby = 16 UTC ≈ 18 CEST). */
const TARGET_HOURS_ROME = new Set([17, 18]);
const SCHOOL_SIGNOFF = "MusicPro School Carasco";

export type TeacherWeeklyScheduleRecipient = {
  memberId: string;
  email: string;
  firstName: string;
  lastName: string;
};

export type IncomingWeekBounds = {
  weekStart: string;
  weekEndInclusive: string;
  weekEndExclusive: string;
  issueDate: string;
};

export function isoWeekdayInRome(now: Date = new Date()): number {
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: ROME,
    weekday: "short",
  }).format(now);
  const map: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return map[label] ?? 1;
}

function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Lunedì–domenica entranti se oggi è domenica alle 17 a Roma; altrimenti null. */
export function incomingWeekBoundsIfDue(
  now: Date = new Date(),
): IncomingWeekBounds | null {
  if (isoWeekdayInRome(now) !== 7) return null;
  if (!TARGET_HOURS_ROME.has(hourInRome(now))) return null;

  const issueDate = todayInRome();
  const weekStart = addDaysIso(issueDate, 1);
  const weekEndInclusive = addDaysIso(weekStart, 6);
  const weekEndExclusive = addDaysIso(weekStart, 7);

  return {
    weekStart,
    weekEndInclusive,
    weekEndExclusive,
    issueDate,
  };
}

export async function listTeachersForWeeklyScheduleEmail(
  client: WeeklyClient,
): Promise<TeacherWeeklyScheduleRecipient[]> {
  const { data: profiles, error } = await client
    .from("teacher_profiles")
    .select("member_id")
    .eq("weekly_schedule_email", true);

  if (error) {
    throw new Error(`Impossibile caricare i docenti: ${error.message}`);
  }

  const ids = (profiles ?? []).map((row) => row.member_id);
  if (ids.length === 0) return [];

  const { data: members, error: membersError } = await client
    .from("members")
    .select("id, email, first_name, last_name")
    .in("id", ids);

  if (membersError) {
    throw new Error(`Impossibile caricare i docenti: ${membersError.message}`);
  }

  const out: TeacherWeeklyScheduleRecipient[] = [];
  for (const member of members ?? []) {
    const email = member.email?.trim();
    if (!email) continue;
    out.push({
      memberId: member.id,
      email,
      firstName: member.first_name,
      lastName: member.last_name,
    });
  }
  return out;
}

export async function claimTeacherWeeklyScheduleSend(
  client: WeeklyClient,
  memberId: string,
  weekStart: string,
): Promise<boolean> {
  const { error } = await client.from("teacher_weekly_schedule_log").insert({
    member_id: memberId,
    week_start: weekStart,
  });

  if (error?.code === "23505") return false;
  if (error) {
    throw new Error(
      `Impossibile registrare invio orario: ${error.message}`,
    );
  }
  return true;
}

function formatItDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function teacherDisplayName(first: string, last: string): string {
  return `${first.trim()} ${last.trim()}`.trim();
}

export function buildTeacherWeeklyScheduleEmail(input: {
  firstName: string;
  lastName: string;
  weekStart: string;
  weekEndInclusive: string;
}): { subject: string; text: string; html: string } {
  const name = teacherDisplayName(input.firstName, input.lastName);
  const from = formatItDate(input.weekStart);
  const to = formatItDate(input.weekEndInclusive);
  const subject = "Invio orario settimanale delle lezioni";
  const text = [
    `Gentile ${name},`,
    "",
    `in allegato, l'orario settimanale delle lezioni dal ${from} al ${to}.`,
    "",
    "Saluti,",
    SCHOOL_SIGNOFF,
    schoolEmailTextFooter(),
  ].join("\n");

  const html = wrapSchoolEmail({
    kicker: "Orario settimanale",
    title: subject,
    htmlBody: schoolEmailBodyFromText(
      [
        `Gentile ${name},`,
        "",
        `in allegato, l'orario settimanale delle lezioni dal ${from} al ${to}.`,
        "",
        "Saluti,",
        SCHOOL_SIGNOFF,
      ].join("\n"),
    ),
    appOrigin: SCHOOL_APP_URL,
  });

  return { subject, text, html };
}

export async function loadTeacherWeekLessons(
  client: WeeklyClient,
  teacherMemberId: string,
  bounds: Pick<
    IncomingWeekBounds,
    "weekStart" | "weekEndExclusive"
  >,
): Promise<CalendarLesson[]> {
  return listLessonsInRange(client, {
    teacherMemberId,
    from: bounds.weekStart,
    to: bounds.weekEndExclusive,
  });
}

export type SendTeacherWeeklyScheduleEmailInput = {
  to: string;
  firstName: string;
  lastName: string;
  weekStart: string;
  weekEndInclusive: string;
  pdfBase64: string;
  filename?: string;
};

export async function sendTeacherWeeklyScheduleEmail(
  client: WeeklyClient,
  input: SendTeacherWeeklyScheduleEmailInput,
): Promise<{ ok: boolean; error?: string; skipped?: boolean }> {
  const { subject, text, html } = buildTeacherWeeklyScheduleEmail(input);
  const result = await sendSingleEmail(client, {
    to: input.to,
    subject,
    body: text,
    html,
    attachments: [
      {
        filename: input.filename ?? "OrarioSettimanale.pdf",
        contentBase64: input.pdfBase64,
      },
    ],
  });

  if (result.ok) return { ok: true };
  return {
    ok: false,
    skipped: result.skipped,
    error: result.error,
  };
}

export async function setTeacherWeeklyScheduleEmail(
  client: WeeklyClient,
  enabled: boolean,
): Promise<{ success: boolean; errorMessage?: string }> {
  const { error } = await client.rpc("teacher_set_weekly_schedule_email", {
    p_enabled: enabled,
  });
  if (error) {
    return {
      success: false,
      errorMessage: error.message || "Aggiornamento non riuscito.",
    };
  }
  return { success: true };
}

/** Minuti apertura/chiusura griglia per il PDF (default scuola). */
export async function weeklyScheduleGridMinutes(
  client: WeeklyClient,
): Promise<{ openMinute: number; closeMinute: number }> {
  const settings = await getLessonSchoolSettings(client);
  return {
    openMinute: settings?.gridOpenMinute ?? 600,
    closeMinute: settings?.gridCloseMinute ?? 1380,
  };
}