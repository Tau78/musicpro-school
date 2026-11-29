/**
 * Prova manuale: invia OrarioSettimanale.pdf a un docente.
 * Usage: npx tsx scripts/send-teacher-weekly-pdf-one.ts [--last-name Andreoni] [--first-name Mauro] [--no-log]
 */
import { createClient } from "@supabase/supabase-js";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { todayInRome } from "../musicpro/packages/database/src/bookings";
import {
  isoWeekdayInRome,
  loadTeacherWeekLessons,
  sendTeacherWeeklyScheduleEmail,
  weeklyScheduleGridMinutes,
} from "../musicpro/packages/database/src/teacher-weekly-schedule";
import type { Database } from "../musicpro/packages/database/src/types/database";
import { getLessonSchoolSettings } from "../musicpro/packages/database/src/lessons-settings";
import { generateTeacherWeeklySchedulePdf } from "../musicpro/apps/web/src/lib/lezioni/teacher-weekly-schedule-pdf";
import { buildTeacherWeeklyScheduleEmail } from "../musicpro/packages/database/src/teacher-weekly-schedule";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "musicpro/package.json"));
const nodemailer = require("nodemailer");

function loadEnv() {
  const envPath = join(root, "musicpro/.env");
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i === -1) continue;
    const k = line.slice(0, i);
    const v = line.slice(i + 1);
    if (!process.env[k]) process.env[k] = v;
  }
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function nextWeekBoundsFromToday(): {
  weekStart: string;
  weekEndInclusive: string;
  weekEndExclusive: string;
  issueDate: string;
} {
  const issueDate = todayInRome();
  const weekStart =
    isoWeekdayInRome() === 7 ? addDays(issueDate, 1) : addDays(issueDate, 1 - isoWeekdayInRome());
  const weekEndInclusive = addDays(weekStart, 6);
  const weekEndExclusive = addDays(weekStart, 7);
  return { weekStart, weekEndInclusive, weekEndExclusive, issueDate };
}

const args = process.argv.slice(2);
function arg(name: string): string {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1]?.trim() ?? "" : "";
}

const lastName = arg("last-name") || "Andreoni";
const firstName = arg("first-name") || "Mauro";
const skipLog = args.includes("--no-log");

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Supabase URL o service role mancanti");
  process.exit(1);
}

async function main() {
const service = createClient<Database>(url, key);

let query = service
  .from("members")
  .select("id, first_name, last_name, email")
  .ilike("last_name", `${lastName}%`)
  .ilike("first_name", `${firstName}%`);

const { data: members, error: memberError } = await query.limit(5);
if (memberError || !members?.length) {
  console.error("Docente non trovato:", memberError?.message ?? "nessuna riga");
  process.exit(1);
}

const teacher = members[0]!;
const email = teacher.email?.trim();
if (!email) {
  console.error("Email mancante");
  process.exit(1);
}

const bounds = nextWeekBoundsFromToday();
const [lessons, grid, school] = await Promise.all([
  loadTeacherWeekLessons(service, teacher.id, bounds),
  weeklyScheduleGridMinutes(service),
  getLessonSchoolSettings(service),
]);

const teacherLabel = `${teacher.last_name} ${teacher.first_name}`.trim();
const pdf = await generateTeacherWeeklySchedulePdf({
  teacherLabel,
  weekStart: bounds.weekStart,
  weekEndInclusive: bounds.weekEndInclusive,
  issueDate: bounds.issueDate,
  lessons,
  gridOpenMinute: school?.gridOpenMinute ?? grid.openMinute,
  gridCloseMinute: school?.gridCloseMinute ?? grid.closeMinute,
});

if (!skipLog) {
  await service
    .from("teacher_weekly_schedule_log")
    .delete()
    .match({ member_id: teacher.id, week_start: bounds.weekStart });
}

const pdfBase64 = Buffer.from(pdf.bytes).toString("base64");
let mail = await sendTeacherWeeklyScheduleEmail(service, {
  to: email,
  firstName: teacher.first_name,
  lastName: teacher.last_name,
  weekStart: bounds.weekStart,
  weekEndInclusive: bounds.weekEndInclusive,
  pdfBase64,
  filename: "OrarioSettimanale.pdf",
});

let via: "resend" | "smtp" = "resend";
if (!mail.ok && process.env.GOOGLE_SMTP_APP_PASSWORD?.trim()) {
  via = "smtp";
  const { subject, text, html } = buildTeacherWeeklyScheduleEmail({
    firstName: teacher.first_name,
    lastName: teacher.last_name,
    weekStart: bounds.weekStart,
    weekEndInclusive: bounds.weekEndInclusive,
  });
  const user = process.env.GOOGLE_SMTP_USER!.trim();
  const pass = process.env.GOOGLE_SMTP_APP_PASSWORD.replace(/\s+/g, "").trim();
  const from =
    process.env.GOOGLE_SMTP_FROM?.trim() ||
    `MusicPro School <${user}>`;
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
  try {
    await transporter.sendMail({
      from,
      to: email,
      subject,
      text,
      html,
      attachments: [
        {
          filename: "OrarioSettimanale.pdf",
          content: Buffer.from(pdf.bytes),
          contentType: "application/pdf",
        },
      ],
    });
    mail = { ok: true };
  } catch (err) {
    mail = {
      ok: false,
      error: err instanceof Error ? err.message : "SMTP fallito",
    };
  }
}

console.log(
  JSON.stringify(
    {
      teacher: teacherLabel,
      email,
      weekStart: bounds.weekStart,
      weekEndInclusive: bounds.weekEndInclusive,
      lessons: lessons.length,
      totalHours: pdf.totalHours,
      via,
      mail,
    },
    null,
    2,
  ),
);

if (!mail.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});