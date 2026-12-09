import { ImageResponse } from "next/og";

import { romeToday } from "@musicpro/database";

import {
  FONT_BEBAS_NEUE_BASE64,
  FONT_MONTSERRAT_BOLD_BASE64,
  FONT_MONTSERRAT_EXTRABOLD_BASE64,
  LM_DIGEST_BG_BASE64,
} from "@/lib/last-minute/digest-assets-base64";
import { LM_LOGO_PNG_BASE64 } from "@/lib/last-minute/lm-logo-base64";

const W = 1080;
const H = 1920;
const SAFE_X = 65;

const ALERT = "#F2453A";
const WHITE = "#ffffff";
const NAVY = "#1e3a5f";

function b64ToArrayBuffer(b64: string): ArrayBuffer {
  const buf = Buffer.from(b64, "base64");
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

async function loadFonts() {
  return [
    {
      name: "Montserrat",
      data: b64ToArrayBuffer(FONT_MONTSERRAT_BOLD_BASE64),
      weight: 700 as const,
      style: "normal" as const,
    },
    {
      name: "Montserrat",
      data: b64ToArrayBuffer(FONT_MONTSERRAT_EXTRABOLD_BASE64),
      weight: 800 as const,
      style: "normal" as const,
    },
    {
      name: "Bebas Neue",
      data: b64ToArrayBuffer(FONT_BEBAS_NEUE_BASE64),
      weight: 400 as const,
      style: "normal" as const,
    },
  ];
}

function romeMinutesFromIso(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

export function lastMinuteStoryWhenLabel(
  dayRome: string,
  todayRome = romeToday(),
  occupancyEndAt?: string,
): string {
  const eveningOccupancy =
    occupancyEndAt == null ? true : romeMinutesFromIso(occupancyEndAt) > 20 * 60;

  if (dayRome === todayRome) return eveningOccupancy ? "STASERA" : "OGGI";
  const [y, m, d] = todayRome.split("-").map(Number);
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
  const tomorrowRome = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(tomorrow);
  if (dayRome === tomorrowRome) return "DOMANI";
  return "PRESTO";
}

export interface RenderDigestImageInput {
  dayRome: string;
  slotsLiberi: number;
  whenLabel?: string;
  occupancyEndAt?: string;
  tierHint?: string;
}

export async function renderLastMinuteDigestPng(
  input: RenderDigestImageInput,
): Promise<Buffer> {
  const bgDataUri = `data:image/jpeg;base64,${LM_DIGEST_BG_BASE64}`;
  const logoDataUri = `data:image/png;base64,${LM_LOGO_PNG_BASE64}`;
  const fonts = await loadFonts();
  const when =
    input.whenLabel ??
    lastMinuteStoryWhenLabel(input.dayRome, romeToday(), input.occupancyEndAt);
  const headline = `C'è una offerta last minute per ${when}!`;
  const scarcity = `Slot ancora liberi: ${input.slotsLiberi}`;
  const tierHint = input.tierHint?.trim() ?? "";

  const response = new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          flexDirection: "column",
          position: "relative",
          backgroundColor: "#0c1828",
        }}
      >
        <img
          src={bgDataUri}
          alt=""
          width={W}
          height={H}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: W,
            height: H,
            objectFit: "cover",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: W,
            height: H,
            background:
              "linear-gradient(90deg, rgba(12,24,40,0.92) 0%, rgba(12,24,40,0.55) 42%, rgba(12,24,40,0.15) 72%, rgba(12,24,40,0.05) 100%)",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            paddingTop: 252,
            paddingLeft: SAFE_X,
            paddingRight: SAFE_X,
            width: W,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: "Bebas Neue",
              fontSize: 220,
              lineHeight: 0.92,
              letterSpacing: 2,
            }}
          >
            <span style={{ color: ALERT }}>LAST</span>
            <span style={{ color: WHITE }}>MINUTE</span>
          </div>
          <div
            style={{
              width: 160,
              height: 6,
              backgroundColor: ALERT,
              marginTop: 10,
              marginBottom: 22,
            }}
          />
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: "Montserrat",
              fontWeight: 800,
              fontSize: 36,
              color: WHITE,
              lineHeight: 1.3,
              maxWidth: 920,
              marginBottom: 28,
            }}
          >
            {headline}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              paddingLeft: 36,
              paddingRight: 36,
              paddingTop: 16,
              paddingBottom: 16,
              backgroundColor: NAVY,
              borderRadius: 40,
              alignSelf: "flex-start",
            }}
          >
            <span
              style={{
                fontFamily: "Montserrat",
                fontWeight: 700,
                fontSize: 30,
                color: WHITE,
              }}
            >
              Corri a prendertela!
            </span>
          </div>
        </div>

        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 72,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            width: W,
          }}
        >
          <div
            style={{
              fontFamily: "Montserrat",
              fontWeight: 700,
              fontSize: 28,
              color: WHITE,
              marginBottom: 16,
            }}
          >
            {scarcity}
          </div>
          {tierHint ? (
            <div
              style={{
                fontFamily: "Montserrat",
                fontWeight: 700,
                fontSize: 22,
                color: WHITE,
                opacity: 0.92,
                marginBottom: 12,
                textAlign: "center",
                maxWidth: 940,
                paddingLeft: 40,
                paddingRight: 40,
              }}
            >
              {tierHint}
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              paddingLeft: 20,
              paddingRight: 20,
              paddingTop: 10,
              paddingBottom: 10,
              backgroundColor: ALERT,
              borderRadius: 22,
              marginBottom: 14,
            }}
          >
            <span
              style={{
                fontFamily: "Montserrat",
                fontWeight: 800,
                fontSize: 22,
                color: WHITE,
              }}
            >
              IN APP MUSICPRO SCHOOL
            </span>
          </div>
          <div
            style={{
              fontFamily: "Montserrat",
              fontWeight: 700,
              fontSize: 22,
              color: WHITE,
              marginBottom: 18,
            }}
          >
            school.musicproeventi.it/prenotazioni
          </div>
          <img
            src={logoDataUri}
            alt=""
            width={420}
            height={107}
            style={{ width: 420, height: 107 }}
          />
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts,
    },
  );

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
