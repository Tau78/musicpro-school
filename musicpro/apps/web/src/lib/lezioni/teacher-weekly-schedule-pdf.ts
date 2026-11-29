import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
} from "pdf-lib";

import type { CalendarLesson } from "@musicpro/database";

import { embedSchoolPdfLogo } from "./school-pdf-logo";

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
const ML = 28;
const MR = 28;

const NAVY = rgb(30 / 255, 58 / 255, 95 / 255);
const NAVY_DARK = rgb(12 / 255, 24 / 255, 40 / 255);
const GOLD = rgb(201 / 255, 162 / 255, 39 / 255);
const CREAM = rgb(246 / 255, 243 / 255, 236 / 255);
const TABLE_HEAD = rgb(232 / 255, 222 / 255, 198 / 255);
const BOX_FILL = rgb(255 / 255, 253 / 255, 248 / 255);
const ROW_ALT = rgb(250 / 255, 248 / 255, 243 / 255);
const INK = rgb(26 / 255, 26 / 255, 26 / 255);
const MUTED = rgb(107 / 255, 114 / 255, 128 / 255);
const GRID_LINE = rgb(210 / 255, 200 / 255, 185 / 255);

const ISSUER = "Associazione Culturale M.P. - MusicPro School";
const ISSUER_ADDR = "Zona Loreto 42, 16042 Carasco (GE)";

const DAY_LABELS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

function sanitizePdfText(value: string, font?: PDFFont): string {
  const mapped = value
    .replace(/\u2019/g, "'")
    .replace(/\u2013|\u2014/g, "-")
    .replace(/\u00A0/g, " ")
    .slice(0, 220);
  if (!font) return mapped;
  let out = "";
  for (const ch of mapped) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += "?";
    }
  }
  return out;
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

function lessonCellLines(lesson: CalendarLesson, font: PDFFont): string[] {
  const students =
    lesson.studentNames.length > 0
      ? lesson.studentNames.join(", ")
      : "—";
  const title = sanitizePdfText(
    `${lesson.subjectName || lesson.courseName} — ${students}`,
    font,
  );
  const room = sanitizePdfText(
    lesson.roomName ? `${lesson.roomName}, sede Carasco` : "Sede Carasco",
    font,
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
  const logo = await embedSchoolPdfLogo(pdf);

  const page = pdf.addPage(LANDSCAPE);
  const { width, height } = page.getSize();
  const right = width - MR;

  page.drawRectangle({ x: 0, y: 0, width, height, color: CREAM });

  const logoH = 38;
  const logoW = logo ? (logo.width / logo.height) * logoH : 0;
  const headerBarH = 52;
  const headerY = height - headerBarH;

  page.drawRectangle({
    x: 0,
    y: headerY,
    width,
    height: headerBarH,
    color: NAVY,
  });

  if (logo) {
    page.drawImage(logo, {
      x: ML,
      y: headerY + (headerBarH - logoH) / 2,
      width: logoW,
      height: logoH,
    });
  }

  const titleX = ML + logoW + (logo ? 14 : 0);
  page.drawText(sanitizePdfText("Orario settimanale docente", fontBold), {
    x: titleX,
    y: headerY + headerBarH - 18,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(sanitizePdfText(ISSUER, font), {
    x: titleX,
    y: headerY + headerBarH - 32,
    size: 8,
    font,
    color: GOLD,
  });

  page.drawRectangle({
    x: 0,
    y: headerY - 2.5,
    width,
    height: 2.5,
    color: GOLD,
  });

  const dayDatesList = dayDates(input.weekStart);
  const totalHours = input.lessons.reduce(
    (sum, lesson) => sum + lessonDurationHours(lesson),
    0,
  );

  let y = headerY - 16;
  page.drawText(
    sanitizePdfText(`Docente: ${input.teacherLabel}`, fontBold),
    {
      x: ML,
      y: y - 11,
      size: 11,
      font: fontBold,
      color: NAVY_DARK,
    },
  );

  y -= 22;
  page.drawText(
    `Periodo: ${formatItDate(input.weekStart)} – ${formatItDate(input.weekEndInclusive)}`,
    { x: ML, y: y - 10, size: 9.5, font, color: INK },
  );

  const totalLabel = `Totale ore: ${Math.round(totalHours)}h`;
  page.drawText(totalLabel, {
    x: ML + 248,
    y: y - 10,
    size: 9.5,
    font: fontBold,
    color: NAVY,
  });

  const metaRight = `Data emissione: ${formatItDate(input.issueDate)}`;
  page.drawText(metaRight, {
    x: right - font.widthOfTextAtSize(metaRight, 9),
    y: y - 10,
    size: 9,
    font,
    color: MUTED,
  });
  page.drawText("Firma: ____________________", {
    x: right - 160,
    y: y - 24,
    size: 9,
    font,
    color: MUTED,
  });

  y -= 36;
  const timeColW = 44;
  const gridW = width - ML - MR - timeColW;
  const colW = gridW / 7;
  const headerH = 24;
  const slots = hourSlots(input.gridOpenMinute, input.gridCloseMinute);
  const footerH = 22;
  const gridTop = y - headerH;
  const rowH = (gridTop - 20 - footerH) / Math.max(slots.length, 1);

  page.drawRectangle({
    x: ML,
    y: gridTop,
    width: width - ML - MR,
    height: headerH,
    color: TABLE_HEAD,
    borderColor: GRID_LINE,
    borderWidth: 0.6,
  });

  page.drawText("Ora", {
    x: ML + 8,
    y: gridTop + 8,
    size: 8,
    font: fontBold,
    color: NAVY_DARK,
  });

  for (let d = 0; d < 7; d += 1) {
    const x = ML + timeColW + d * colW;
    const label = `${DAY_LABELS[d]} ${formatItDate(dayDatesList[d]!)}`;
    page.drawText(sanitizePdfText(label, fontBold), {
      x: x + 4,
      y: gridTop + 8,
      size: 7,
      font: fontBold,
      color: NAVY_DARK,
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
    const timeBg = i % 2 === 0 ? ROW_ALT : rgb(1, 1, 1);
    page.drawRectangle({
      x: ML,
      y: rowY,
      width: timeColW,
      height: rowH,
      color: timeBg,
      borderColor: GRID_LINE,
      borderWidth: 0.5,
    });
    page.drawText(formatHm(hour, 0), {
      x: ML + 8,
      y: rowY + rowH / 2 - 4,
      size: 8,
      font,
      color: NAVY,
    });

    for (let d = 0; d < 7; d += 1) {
      const x = ML + timeColW + d * colW;
      page.drawRectangle({
        x,
        y: rowY,
        width: colW,
        height: rowH,
        color: i % 2 === 0 ? rgb(1, 1, 1) : ROW_ALT,
        borderColor: GRID_LINE,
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
        color: BOX_FILL,
        borderColor: GOLD,
        borderWidth: 0.8,
      });

      const lines = lessonCellLines(lesson, font);
      let lineY = rowY + rowH - 7;
      const size = rowH < 28 ? 5.5 : 6;
      for (const line of lines) {
        page.drawText(line, {
          x: x + inset + 3,
          y: lineY - size,
          size,
          font,
          color: INK,
        });
        lineY -= size + 2;
      }
    }
  }

  page.drawText(`Progressivo ore: ${Math.round(totalHours)}h`, {
    x: ML,
    y: 14,
    size: 9,
    font: fontBold,
    color: NAVY,
  });
  page.drawText(sanitizePdfText(ISSUER_ADDR, font), {
    x: ML,
    y: 4,
    size: 7.5,
    font,
    color: MUTED,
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