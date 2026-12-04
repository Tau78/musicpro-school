#!/usr/bin/env node
/**
 * Store promo 9:16 — composizione da manifest (HTML/CSS + Chromium @3x → Lanczos).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "../musicpro/node_modules/playwright/index.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MARK_PNG = join(ROOT, "store/android/it-IT/images/icon-512.png");
const MANIFEST = join(ROOT, "docs/assets/school/store-promo-v1/manifest.json");
const OUT_DIR = join(ROOT, "docs/assets/school/store-promo-v1");

const W = 1080;
const H = 1920;
/** +20% rispetto al pilota (21px → 25px) */
const SUB_FONT_PX = 25;

function b64(path) {
  const buf = readFileSync(path);
  const ext = path.endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${ext};base64,${buf.toString("base64")}`;
}

function htmlTemplate({ shotPath, headline, sub }) {
  const shot = b64(shotPath);
  const mark = b64(MARK_PNG);
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8" />
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  body {
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
    background: #080a0e;
    color: #fafafa;
    position: relative;
  }
  .bg {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 95% 55% at 50% 8%, rgba(30, 58, 95, 0.55) 0%, transparent 58%),
      radial-gradient(ellipse 70% 45% at 88% 42%, rgba(201, 162, 39, 0.14) 0%, transparent 52%),
      radial-gradient(ellipse 60% 50% at 12% 78%, rgba(30, 58, 95, 0.22) 0%, transparent 55%),
      linear-gradient(168deg, #0c1018 0%, #06080c 42%, #050608 100%);
  }
  .grain {
    position: absolute;
    inset: 0;
    opacity: 0.045;
    mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 180px 180px;
    pointer-events: none;
  }
  .stage {
    position: relative;
    z-index: 1;
    width: ${W}px;
    height: ${H}px;
    padding: 72px 88px 0;
    display: flex;
    flex-direction: column;
  }
  .eyebrow {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 16px 8px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    box-shadow: 0 1px 0 rgba(255,255,255,0.06) inset, 0 8px 32px rgba(0,0,0,0.35);
  }
  .eyebrow img {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    display: block;
  }
  .eyebrow span {
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.02em;
    color: #f4f4f5;
  }
  .eyebrow .school {
    font-family: ui-serif, Georgia, "Times New Roman", serif;
    font-weight: 700;
    color: #fff;
  }
  .headline {
    margin-top: 28px;
    font-family: ui-serif, Georgia, "Times New Roman", serif;
    font-size: 52px;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
    text-wrap: balance;
    color: #ffffff;
    text-shadow: 0 2px 24px rgba(0,0,0,0.45);
  }
  .sub {
    margin-top: 18px;
    max-width: 880px;
    font-size: ${SUB_FONT_PX}px;
    font-weight: 400;
    line-height: 1.4;
    letter-spacing: -0.01em;
    text-wrap: balance;
    color: #d4d4d8;
  }
  .phone-wrap {
    flex: 1;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 36px;
    margin-top: 8px;
  }
  .phone {
    width: 832px;
    transform: translateY(24px);
    filter:
      drop-shadow(0 4px 6px rgba(0,0,0,0.25))
      drop-shadow(0 24px 48px rgba(0,0,0,0.55))
      drop-shadow(0 48px 96px rgba(0,0,0,0.45));
  }
  .phone-shell {
    border-radius: 52px;
    padding: 11px;
    background: linear-gradient(145deg, #2a2d35 0%, #14161c 38%, #0a0b0f 100%);
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow:
      0 0 0 1px rgba(0,0,0,0.5) inset,
      0 1px 0 rgba(255,255,255,0.08) inset;
  }
  .phone-screen {
    border-radius: 42px;
    overflow: hidden;
    line-height: 0;
    background: #0b0f14;
  }
  .phone-screen img {
    width: 100%;
    height: auto;
    display: block;
  }
</style>
</head>
<body>
  <div class="bg"></div>
  <div class="grain"></div>
  <div class="stage">
    <div class="eyebrow">
      <img src="${mark}" alt="" />
      <span>MusicPro <span class="school">School</span></span>
    </div>
    <h1 class="headline">${headline}</h1>
    <p class="sub">${sub}</p>
    <div class="phone-wrap">
      <div class="phone">
        <div class="phone-shell">
          <div class="phone-screen">
            <img src="${shot}" alt="" width="810" height="1440" />
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function downscaleLanczos(src, dst) {
  const py = `
from PIL import Image
im = Image.open(${JSON.stringify(src)})
if im.size != (${W * 3}, ${H * 3}):
    im = im.resize((${W * 3}, ${H * 3}), Image.Resampling.LANCZOS)
out = im.resize((${W}, ${H}), Image.Resampling.LANCZOS)
out.save(${JSON.stringify(dst)}, "PNG", optimize=True)
print("OK", ${JSON.stringify(dst)}, out.size)
`;
  const r = spawnSync("python3", ["-c", py], { encoding: "utf-8" });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(1);
  }
  process.stdout.write(r.stdout);
}

async function renderSlide(slide) {
  const shotPath = join(OUT_DIR, slide.source);
  if (!existsSync(shotPath)) {
    throw new Error(`Sorgente mancante: ${shotPath}`);
  }
  const outPath = join(OUT_DIR, slide.out);
  const tmpHi = join(OUT_DIR, `.tmp-${slide.out}`);
  const htmlPath = join(OUT_DIR, `.compose-${slide.id}.html`);
  let html = htmlTemplate({
    shotPath,
    headline: slide.headline,
    sub: slide.sub,
  });
  html = html.replace(/<\/?motion\.div>/g, (m) => m.replace("motion.", ""));

  writeFileSync(htmlPath, html, "utf8");

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });
  await page.waitForTimeout(350);
  await page.screenshot({ path: tmpHi, type: "png", animations: "disabled" });
  await browser.close();

  downscaleLanczos(tmpHi, outPath);
  console.log("rendered", outPath);
}

async function main() {
  const arg = process.argv[2];
  const data = JSON.parse(readFileSync(MANIFEST, "utf8"));
  mkdirSync(OUT_DIR, { recursive: true });

  let slides = data.slides;
  if (arg && arg !== "--all") {
    const id = arg.replace(/^--/, "");
    slides = slides.filter((s) => s.id === id || s.out === id);
    if (!slides.length) {
      console.error("Slide non trovata:", arg);
      process.exit(1);
    }
  }

  for (const slide of slides) {
    await renderSlide(slide);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});