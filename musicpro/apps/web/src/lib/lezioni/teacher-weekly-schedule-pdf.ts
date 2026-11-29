import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import type { CalendarLesson } from "@musicpro/database";

export interface TeacherWeeklySchedulePdfInput {
  teacherLabel: string;
  weekStart: string;
  weekEndInclusive: string;
  issueDate: string;
  lessons: CalendarLesson[];
  gridOpenMinute: number;
  gridCloseMinute: number;
}

export interface GeneratedTeacherWeeklySchedulePdf {
  bytes: Uint8Array;
  filename: string;
  contentType: "application/pdf";
  totalHours: number;
}

const LANDSCAPE: [number, number] = [841.89, 595.28];
const MARGIN = 24;

const COLOR_RED = rgb(0.78, 0.12, 0.12);
const COLOR_NAVY = rgb(0.12, 0.23, 0.37);
const COLOR_ORANGE = rgb(0.98, 0.65, 0.35);
const COLOR_PEACH = rgb(1, 0.93, 0.87);

const DAY_LABELS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

function sanitizePdfText(value: string): string {
  return value
    .replace(/\u2019/g, "'")
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u00A0/g, " ")
    .slice(0, 220);
}

function formatItDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

function addDaysIso(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function romeHm(iso: string): { h: number; m: number } {
  const time = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
  const [h, m] = time.split(":").map(Number);
  return { h: h === 24 ? 0 : h, m };
}

function romeDateIso(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function formatHm(h: number, m: number): string {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function lessonDurationHours(lesson: CalendarLesson): number {
  if (!lesson.startsAt || !lesson.endsAt) return 0;
  const ms =
    new Date(lesson.endsAt).getTime() - new Date(lesson.startsAt).getTime();
  return Math.max(0, ms / 3_600_000);
}

function lessonCellLines(lesson: CalendarLesson): string[] {
  const students =
    lesson.studentNames.length > 0
      ? lesson.studentNames.join(", ")
      : "—";
  const title = sanitizePdfText(
    `${lesson.subjectName || lesson.courseName} per ${students}`,
  );
  const room = sanitizePdfText(
    lesson.roomName ? `${lesson.roomName}, A.C. MusicPro` : "A.C. MusicPro",
  );
  const start = romeHm(lesson.startsAt!);
  const end = romeHm(lesson.endsAt!);
  const interval = `${formatHm(start.h, start.m)}-${formatHm(end.h, end.m)}`;
  return [title, room, interval];
}

function dayDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysIso(weekStart, i));
}

function hourSlots(openMinute: number, closeMinute: number): number[] {
  const startHour = Math.floor(openMinute / 60);
  const endHour = Math.ceil(closeMinute / 60);
  const slots: number[] = [];
  for (let h = startHour; h <= endHour; h += 1) slots.push(h);
  return slots;
}

export async function generateTeacherWeeklySchedulePdf(
  input: TeacherWeeklySchedulePdfInput,
): Promise<GeneratedTeacherWeeklySchedulePdf> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const page = pdf.addPage(LANDSCAPE);
  const { width, height } = page.getSize();
  const dayDatesList = dayDates(input.weekStart);
  const totalHours = input.lessons.reduce(
    (sum, lesson) => sum + lessonDurationHours(lesson),
    0,
  );

  let y = height - MARGIN;
  page.drawText(
    sanitizePdfText(`Orario del docente: ${input.teacherLabel}`),
    {
      x: MARGIN,
      y: y - 12,
      size: 14,
      font: fontBold,
      color: COLOR_RED,
    },
  );
  y -= 18;
  page.drawText(
    `Periodo dal: ${formatItDate(input.weekStart)} al ${formatItDate(input.weekEndInclusive)}`,
    { x: MARGIN, y: y - 10, size: 10, font, color: COLOR_RED },
  );
  const totalLabel = `Totale ore ${Math.round(totalHours)}h`;
  page.drawText(totalLabel, {
    x: MARGIN + 280,
    y: y - 10,
    size: 10,
    font: fontBold,
    color: COLOR_RED,
  });

  const issue = `Data: ${formatItDate(input.issueDate)}`;
  page.drawText(issue, {
    x: width - MARGIN - 120,
    y: height - MARGIN - 12,
    size: 10,
    font,
    color: COLOR_RED,
  });
  page.drawText("Firma: __________", {
    x: width - MARGIN - 120,
    y: height - MARGIN - 28,
    size: 10,
    font,
    color: COLOR_RED,
  });

  y -= 24;
  const timeColW = 42;
  const gridW = width - MARGIN * 2 - timeColW;
  const colW = gridW / 7;
  const headerH = 22;
  const slots = hourSlots(input.gridOpenMinute, input.gridCloseMinute);
  const footerH = 28;
  const gridTop = y - headerH;
  const rowH =
    (gridTop - MARGIN - footerH) / Math.max(slots.length, 1);

  page.drawRectangle({
    x: MARGIN,
    y: gridTop,
    width: width - MARGIN * 2,
    height: headerH,
    color: COLOR_NAVY,
  });

  page.drawText("ORA", {
    x: MARGIN + 6,
    y: gridTop + 6,
    size: 9,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  for (let d = 0; d < 7; d += 1) {
    const x = MARGIN + timeColW + d * colW;
    const label = `${DAY_LABELS[d]} ${formatItDate(dayDatesList[d]!)}`;
    page.drawText(sanitizePdfText(label), {
      x: x + 3,
      y: gridTop + 6,
      size: 7,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
  }

  const lessonsByDayHour = new Map<string, CalendarLesson[]>();
  for (const lesson of input.lessons) {
    if (!lesson.startsAt) continue;
    const date = romeDateIso(lesson.startsAt);
    const { h } = romeHm(lesson.startsAt);
    const key = `${date}|${h}`;
    const list = lessonsByDayHour.get(key) ?? [];
    list.push(lesson);
    lessonsByDayHour.set(key, list);
  }

  for (let i = 0; i < slots.length; i += 1) {
    const hour = slots[i]!;
    const rowY = gridTop - (i + 1) * rowH;
    const timeBg = i % 2 === 0 ? COLOR_ORANGE : rgb(1, 1, 1);
    page.drawRectangle({
      x: MARGIN,
      y: rowY,
      width: timeColW,
      height: rowH,
      color: timeBg,
      borderColor: rgb(0.85, 0.85, 0.85),
      borderWidth: 0.5,
    });
    page.drawText(formatHm(hour, 0), {
      x: MARGIN + 6,
      y: rowY + rowH / 2 - 4,
      size: 8,
      font,
      color: COLOR_RED,
    });

    for (let d = 0; d < 7; d += 1) {
      const x = MARGIN + timeColW + d * colW;
      page.drawRectangle({
        x,
        y: rowY,
        width: colW,
        height: rowH,
        borderColor: rgb(0.85, 0.85, 0.85),
        borderWidth: 0.5,
      });

      const date = dayDatesList[d]!;
      const cellLessons = lessonsByDayHour.get(`${date}|${hour}`) ?? [];
      if (cellLessons.length === 0) continue;

      const lesson = cellLessons[0]!;
      const inset = 2;
      page.drawRectangle({
        x: x + inset,
        y: rowY + inset,
        width: colW - inset * 2,
        height: rowH - inset * 2,
        color: COLOR_PEACH,
        borderColor: COLOR_RED,
        borderWidth: 0.6,
      });

      const lines = lessonCellLines(lesson);
      let lineY = rowY + rowH - 8;
      const size = rowH < 28 ? 5.5 : 6.5;
      for (const line of lines) {
        page.drawText(line, {
          x: x + inset + 2,
          y: lineY - size,
          size,
          font,
          color: COLOR_RED,
        });
        lineY -= size + 2;
      }
    }
  }

  page.drawText(`Progressivo ore: ${Math.round(totalHours)}h`, {
    x: MARGIN,
    y: MARGIN,
    size: 10,
    font: fontBold,
    color: COLOR_RED,
  });

  const bytes = await pdf.save();
  const slug = input.teacherLabel
    .trim()
    .split(/\s+/)[0]
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  return {
    bytes,
    filename: slug
      ? `OrarioSettimanale-${slug}.pdf`
      : "OrarioSettimanale.pdf",
    contentType: "application/pdf",
    totalHours,
  };
}