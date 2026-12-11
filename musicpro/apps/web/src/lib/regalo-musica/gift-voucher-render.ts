import fs from "node:fs";

import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";

import {
  templateFileForDelivery,
  voucherFontPath,
  voucherLayoutPath,
} from "./asset-paths";
import type { GiftDeliveryMode } from "./delivery-mode";
import { giftDeliveryUsesSedeTemplate } from "./delivery-mode";

type LineSpec = {
  key: string;
  prefix?: string;
  suffix?: string;
  y: number;
  fontSize: number;
  shadow?: number;
};

type LayoutProfile = {
  template: string;
  lines: LineSpec[];
  auguri?: { y: number; fontSize: number };
};

type VoucherLayoutFile = {
  canvas: { width: number; height: number };
  profiles: { email: LayoutProfile; sede: LayoutProfile };
  fontFile: string;
};

/** Larghezza utile sul rotolo (px) per non sforare mic/sigillo. */
const AUGURI_MAX_WIDTH_PX = 1100;
/** Max righe frase sotto lo strumento. */
const AUGURI_MAX_LINES = 2;

function loadLayoutFile(): VoucherLayoutFile {
  const raw = fs.readFileSync(voucherLayoutPath(), "utf8");
  return JSON.parse(raw) as VoucherLayoutFile;
}

function escapeSvg(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function lineDisplayText(
  spec: LineSpec,
  lessonCount: number,
  instrumentLine: string,
): string {
  if (spec.key === "buono") {
    return (spec.prefix ?? "BUONO DA").trim();
  }
  if (spec.key === "lezioni") {
    return `${lessonCount}${spec.suffix ?? " LEZIONI"}`;
  }
  if (spec.key === "strumento") {
    const upper = instrumentLine.toUpperCase();
    if (spec.prefix && !upper.startsWith(spec.prefix.trim().toUpperCase())) {
      return `${spec.prefix}${upper}`;
    }
    return upper;
  }
  return "";
}

/**
 * Spezza la frase auguri in max N righe senza sforare la pergamena.
 * Stima caratteri da fontSize (serif ~0.52em) e larghezza utile.
 */
export function wrapAuguriMessage(
  message: string,
  fontSize: number,
  maxWidthPx = AUGURI_MAX_WIDTH_PX,
  maxLines = AUGURI_MAX_LINES,
): string[] {
  const cleaned = message.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const maxChars = Math.max(
    12,
    Math.floor(maxWidthPx / Math.max(fontSize * 0.52, 1)),
  );

  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";
  let wordIndex = 0;

  const ellipsize = (line: string) => {
    let out = line.trim();
    if (out.length > maxChars - 1) {
      out = out.slice(0, maxChars - 1).trimEnd();
      out = out.replace(/\s+\S*$/, "").trimEnd() || out;
    }
    return `${out}…`;
  };

  while (wordIndex < words.length && lines.length < maxLines) {
    const w = words[wordIndex]!;
    const next = current ? `${current} ${w}` : w;
    const lastSlot = lines.length === maxLines - 1;

    if (next.length <= maxChars) {
      current = next;
      wordIndex += 1;
      continue;
    }

    if (!current) {
      // parola più lunga della riga
      lines.push(ellipsize(w));
      wordIndex += 1;
      current = "";
      break;
    }

    if (lastSlot) {
      lines.push(ellipsize(current));
      current = "";
      break;
    }

    lines.push(current);
    current = "";
  }

  if (current && lines.length < maxLines) {
    const leftover = wordIndex < words.length;
    lines.push(leftover ? ellipsize(current) : current);
  }

  return lines;
}

export type RenderGiftVoucherInput = {
  lessonCount: number;
  instrumentLine: string;
  personalMessage?: string;
  deliveryMode: GiftDeliveryMode;
  preview?: boolean;
};

/**
 * Evita sovrapposizione BUONO DA / N LEZIONI: Alfa Slab ha ascent alto,
 * il gap tra baseline nel JSON può essere troppo stretto per Resvg.
 */
export function stackLineBaselines(lines: LineSpec[]): LineSpec[] {
  const out: LineSpec[] = [];
  let prevBaseline = 0;
  let prevFontSize = 0;
  for (let i = 0; i < lines.length; i++) {
    const spec = lines[i]!;
    let y = spec.y;
    if (i > 0) {
      // Alfa Slab One: ascent tipografico > em (cap height ~1.15–1.2×fs)
      const minY = Math.round(
        prevBaseline + prevFontSize * 0.28 + spec.fontSize * 1.22 + 40,
      );
      y = Math.max(y, minY);
    }
    out.push({ ...spec, y });
    prevBaseline = y;
    prevFontSize = spec.fontSize;
  }
  return out;
}

/**
 * Overlay testo → PNG con Resvg (carica il TTF Alfa Slab).
 * Su Vercel lo sharp/librsvg ignora @font-face data-URI → testo invisibile.
 */
function rasterizeTextOverlay(svg: string, width: number): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    font: {
      fontFiles: [voucherFontPath()],
      loadSystemFonts: true,
      defaultFontFamily: "Alfa Slab One",
    },
  });
  return Buffer.from(resvg.render().asPng());
}

export async function renderGiftVoucherJpeg(
  input: RenderGiftVoucherInput,
): Promise<Buffer> {
  const layoutFile = loadLayoutFile();
  const profile = giftDeliveryUsesSedeTemplate(input.deliveryMode)
    ? layoutFile.profiles.sede
    : layoutFile.profiles.email;
  const basePath = templateFileForDelivery(input.deliveryMode);
  const width = layoutFile.canvas.width;
  const height = layoutFile.canvas.height;
  const centerX = Math.round(width / 2);

  const stacked = stackLineBaselines(profile.lines);
  const textNodes = stacked
    .map((spec) => {
      const label = escapeSvg(
        lineDisplayText(spec, input.lessonCount, input.instrumentLine),
      );
      return `<text x="${centerX}" y="${spec.y}" text-anchor="middle" font-family="Alfa Slab One" font-size="${spec.fontSize}" font-weight="400" fill="#9d0400" filter="url(#redShadow)" letter-spacing="0.02em">${label}</text>`;
    })
    .join("\n");

  const message = (input.personalMessage ?? "").trim();
  const auguriFont = profile.auguri?.fontSize ?? 40;
  const lastStacked = stacked[stacked.length - 1];
  const auguriY0 = Math.max(
    profile.auguri?.y ?? 1785,
    lastStacked
      ? Math.round(lastStacked.y + lastStacked.fontSize * 0.35 + auguriFont + 28)
      : 1785,
  );
  const auguriLineHeight = Math.round(auguriFont * 1.28);
  const auguriLines = profile.auguri
    ? wrapAuguriMessage(message, auguriFont)
    : [];
  const auguri = auguriLines
    .map((line, index) => {
      const y = auguriY0 + index * auguriLineHeight;
      return `<text x="${centerX}" y="${y}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${auguriFont}" fill="#2d2d2d">${escapeSvg(line)}</text>`;
    })
    .join("\n");

  const previewOverlay = input.preview
    ? `<text x="${centerX}" y="${Math.round(height * 0.52)}" text-anchor="middle" font-size="200" font-weight="800" fill="rgba(157,4,0,0.22)" transform="rotate(-28 ${centerX} ${Math.round(height * 0.52)})" font-family="Alfa Slab One, sans-serif">ANTEPRIMA</text>`
    : "";

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="redShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="3" dy="6" stdDeviation="4" flood-color="#000000" flood-opacity="0.28"/>
    </filter>
  </defs>
  ${textNodes}
  ${auguri}
  ${previewOverlay}
</svg>`;

  const overlayPng = rasterizeTextOverlay(svg, width);

  return sharp(basePath)
    .jpeg({ quality: 90, mozjpeg: true })
    .composite([{ input: overlayPng, top: 0, left: 0 }])
    .toBuffer();
}
