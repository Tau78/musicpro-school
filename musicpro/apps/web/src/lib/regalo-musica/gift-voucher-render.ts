import fs from "node:fs";

import sharp from "sharp";

import {
  templateFileForDelivery,
  voucherLayoutPath,
} from "./asset-paths";

type LayoutSpec = {
  canvasWidth: number;
  canvasHeight: number;
  lessonCount: { y: number; fontSize: number; fill: string; fontWeight: number };
  instrument: { y: number; fontSize: number; fill: string; fontWeight: number };
  message: {
    y: number;
    fontSize: number;
    fill: string;
    maxWidth: number;
    lineHeight: number;
  };
};

function loadLayout(): LayoutSpec {
  const raw = fs.readFileSync(voucherLayoutPath(), "utf8");
  return JSON.parse(raw) as LayoutSpec;
}

function escapeSvg(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapMessageLines(text: string, maxCharsPerLine: number, maxLines: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxCharsPerLine && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
    if (lines.length >= maxLines) break;
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines.slice(0, maxLines);
}

export type RenderGiftVoucherInput = {
  lessonCount: number;
  instrumentLine: string;
  personalMessage?: string;
  deliveryMode: "email" | "pickup";
  preview?: boolean;
};

export async function renderGiftVoucherJpeg(
  input: RenderGiftVoucherInput,
): Promise<Buffer> {
  const layout = loadLayout();
  const basePath = templateFileForDelivery(input.deliveryMode);
  const width = layout.canvasWidth;
  const height = layout.canvasHeight;
  const centerX = Math.round(width / 2);

  const lessonText = escapeSvg(`${input.lessonCount} LEZIONI`);
  const instrumentText = escapeSvg(input.instrumentLine.toUpperCase());
  const message = (input.personalMessage ?? "").trim();
  const messageLines = message
    ? wrapMessageLines(message, 42, 4).map((line) => escapeSvg(line))
    : [];

  const messageTspans = messageLines
    .map((line, index) => {
      const dy = index === 0 ? 0 : layout.message.fontSize * layout.message.lineHeight;
      return `<tspan x="${centerX}" dy="${index === 0 ? 0 : dy}">${line}</tspan>`;
    })
    .join("");

  const previewOverlay = input.preview
    ? `
  <text x="50%" y="52%" text-anchor="middle" font-size="220" font-weight="800"
    fill="rgba(157,4,0,0.22)" transform="rotate(-28 ${centerX} ${Math.round(height * 0.52)})"
    font-family="system-ui, sans-serif">ANTEPRIMA</text>
`
    : "";

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <style>
    .lesson { font-family: Georgia, 'Times New Roman', serif; }
    .inst { font-family: Georgia, 'Times New Roman', serif; }
    .msg { font-family: 'Segoe Script', 'Apple Chancery', cursive; }
  </style>
  <text class="lesson" x="${centerX}" y="${layout.lessonCount.y}" text-anchor="middle"
    font-size="${layout.lessonCount.fontSize}" font-weight="${layout.lessonCount.fontWeight}"
    fill="${layout.lessonCount.fill}">${lessonText}</text>
  <text class="inst" x="${centerX}" y="${layout.instrument.y}" text-anchor="middle"
    font-size="${layout.instrument.fontSize}" font-weight="${layout.instrument.fontWeight}"
    fill="${layout.instrument.fill}">${instrumentText}</text>
  ${
    messageTspans
      ? `<text class="msg" x="${centerX}" y="${layout.message.y}" text-anchor="middle" font-size="${layout.message.fontSize}" fill="${layout.message.fill}">${messageTspans}</text>`
      : ""
  }
  ${previewOverlay}
</svg>`;

  return sharp(basePath)
    .jpeg({ quality: 88, mozjpeg: true })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .toBuffer();
}