import fs from "node:fs";

import sharp from "sharp";

import {
  regaloAssetRoot,
  templateFileForDelivery,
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

function fontBase64(): string {
  const path = `${regaloAssetRoot()}/assets/regalo-natale/fonts/AlfaSlabOne-Regular.ttf`;
  return fs.readFileSync(path).toString("base64");
}

export type RenderGiftVoucherInput = {
  lessonCount: number;
  instrumentLine: string;
  personalMessage?: string;
  deliveryMode: GiftDeliveryMode;
  preview?: boolean;
};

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
  const fontData = fontBase64();

  const textNodes = profile.lines
    .map((spec) => {
      const label = escapeSvg(
        lineDisplayText(spec, input.lessonCount, input.instrumentLine),
      );
      return `<text x="${centerX}" y="${spec.y}" text-anchor="middle" font-family="AlfaSlab" font-size="${spec.fontSize}" font-weight="400" fill="#9d0400" filter="url(#redShadow)" style="letter-spacing:0.02em">${label}</text>`;
    })
    .join("\n");

  const message = (input.personalMessage ?? "").trim();
  const auguri =
    message && profile.auguri
      ? `<text x="${centerX}" y="${profile.auguri.y}" text-anchor="middle" font-family="Georgia, serif" font-size="${profile.auguri.fontSize}" fill="#2d2d2d">${escapeSvg(message)}</text>`
      : "";

  const previewOverlay = input.preview
    ? `<text x="${centerX}" y="${Math.round(height * 0.52)}" text-anchor="middle" font-size="200" font-weight="800" fill="rgba(157,4,0,0.22)" transform="rotate(-28 ${centerX} ${Math.round(height * 0.52)})" font-family="system-ui,sans-serif">ANTEPRIMA</text>`
    : "";

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      @font-face {
        font-family: 'AlfaSlab';
        src: url('data:font/ttf;base64,${fontData}') format('truetype');
        font-weight: normal;
        font-style: normal;
      }
    </style>
    <filter id="redShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="4" dy="10" stdDeviation="6" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>
  ${textNodes}
  ${auguri}
  ${previewOverlay}
</svg>`;

  return sharp(basePath)
    .jpeg({ quality: 90, mozjpeg: true })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .toBuffer();
}