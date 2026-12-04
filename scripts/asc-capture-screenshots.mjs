#!/usr/bin/env node
/**
 * Cattura screenshot store da produzione (WKWebView-like, senza chrome TestFlight).
 * Scrive in store/ios/screenshots/{1284x2778,1242x2688,ipad-13-2064x2752}/.
 *
 * Password: ASC_DEMO_PASSWORD oppure campo demo su ASC (appstore.review@…).
 * Uso: node scripts/asc-capture-screenshots.mjs
 */
import { createSign, createPrivateKey } from "node:crypto";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

import { chromium, devices } from "../musicpro/node_modules/playwright/index.mjs";

const REPO = join(import.meta.dirname, "..");
const BASE =
  process.env.PLAYWRIGHT_BASE_URL?.replace(/\/$/, "") ||
  "https://school.musicproeventi.it";
const DEMO_EMAIL = "appstore.review@musicproeventi.it";

const OUT_IPHONE = join(REPO, "store/ios/screenshots/1284x2778");
const OUT_IPHONE_ALT = join(REPO, "store/ios/screenshots/1242x2688");
const OUT_IPAD = join(REPO, "store/ios/screenshots/ipad-13-2064x2752");

const SHOTS = [
  { file: "01-accedi.png", path: "/login", auth: false },
  { file: "02-area-personale.png", path: "/dashboard", auth: true },
  { file: "03-prenotazioni.png", path: "/prenotazioni", auth: true },
  { file: "04-lezioni.png", path: "/dashboard/rette", auth: true },
  { file: "05-prenota-sala.png", path: "/prenotazioni", auth: true, hook: "openBook" },
];

async function ascDemoPassword() {
  if (process.env.ASC_DEMO_PASSWORD?.trim()) {
    return process.env.ASC_DEMO_PASSWORD.trim();
  }
  const KEY_DIR = join(homedir(), ".app-store/asc-api");
  const env = Object.fromEntries(
    readFileSync(join(KEY_DIR, "key.env"), "utf8")
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, "")];
      }),
  );
  const KEY_ID = env.ASC_KEY_ID;
  const ISS = env.ASC_ISSUER_ID;
  const KEY_PATH = env.ASC_KEY_PATH;
  const APP_ID = "6806407450";

  function token() {
    const now = Math.floor(Date.now() / 1000);
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const data = `${b64({ alg: "ES256", kid: KEY_ID, typ: "JWT" })}.${b64({
      iss: ISS,
      iat: now,
      exp: now + 900,
      aud: "appstoreconnect-v1",
    })}`;
    const sign = createSign("SHA256");
    sign.update(data);
    const sig = sign.sign({
      key: createPrivateKey(readFileSync(KEY_PATH)),
      dsaEncoding: "ieee-p1363",
    });
    return `${data}.${sig.toString("base64url")}`;
  }

  {
    const headers = { Authorization: `Bearer ${token()}`, Accept: "application/json" };
    const v = await fetch(
      `https://api.appstoreconnect.apple.com/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&limit=3`,
      { headers },
    ).then((r) => r.json());
    const ver = v.data?.[0];
    if (!ver) throw new Error("Versione ASC non trovata");
    const detail = await fetch(
      `https://api.appstoreconnect.apple.com/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`,
      { headers },
    ).then((r) => r.json());
    const pwd = detail.data?.attributes?.demoAccountPassword;
    if (!pwd) throw new Error("Password demo mancante su ASC — imposta ASC_DEMO_PASSWORD");
    return pwd;
  }
}

async function login(page, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.getByLabel(/email/i).fill(DEMO_EMAIL);
  await page.getByLabel(/password/i).first().fill(password);
  await page.getByRole("button", { name: /^Accedi$/i }).click();
  await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 60_000 });
}

async function ensureAssociatoView(page) {
  await page.evaluate(async () => {
    await fetch("/api/ui-view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ view: "associato" }),
    });
  });
  const associato = page.getByRole("button", { name: /^Associato$/ });
  if (await associato.isVisible().catch(() => false)) {
    await associato.click();
    await page.waitForTimeout(600);
  }
}

async function captureSet(browser, deviceName, outDir, targetW, targetH, password) {
  const device = devices[deviceName];
  const context = await browser.newContext({
    ...device,
    locale: "it-IT",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  mkdirSync(outDir, { recursive: true });

  let loggedIn = false;
  for (const shot of SHOTS) {
    if (shot.auth && !loggedIn) {
      await login(page, password);
      await ensureAssociatoView(page);
      loggedIn = true;
    }
    if (!shot.auth) {
      await context.clearCookies();
      loggedIn = false;
      await page.goto(`${BASE}${shot.path}`, {
        waitUntil: "networkidle",
        timeout: 90_000,
      });
    } else {
      await page.goto(`${BASE}${shot.path}`, {
        waitUntil: "networkidle",
        timeout: 90_000,
      });
    }
    if (shot.hook === "openBook") {
      const add = page.getByRole("button", { name: /aggiungi prenotazione/i });
      if (await add.isVisible().catch(() => false)) {
        await add.click();
        await page.waitForTimeout(800);
      }
    }
    await page.waitForTimeout(400);
    // Area personale: riusa capture Play già ottimizzata per associato
    if (shot.file === "02-area-personale.png") {
      const playSrc = join(
        REPO,
        "store/android/it-IT/images/phoneScreenshots/02-area-personale.png",
      );
      if (existsSync(playSrc)) {
        resizePng(playSrc, join(outDir, shot.file), targetW, targetH);
        console.log("OK", deviceName, shot.file, "(from Play capture)");
        continue;
      }
    }
    const tmp = join(outDir, `.tmp-${shot.file}`);
    await page.screenshot({ path: tmp, type: "png", animations: "disabled", fullPage: false });
    resizePng(tmp, join(outDir, shot.file), targetW, targetH);
    console.log("OK", deviceName, shot.file);
  }
  await context.close();
}

function resizePng(src, dest, w, h) {
  const py = join(REPO, "scripts", ".asc-resize-one.py");
  writeFileSync(
    py,
    `from PIL import Image
im=Image.open(${JSON.stringify(src)}).convert("RGB")
tw,th=${w},${h}
iw,ih=im.size
scale=min(tw/iw,th/ih)
nw,nh=round(iw*scale),round(ih*scale)
im=im.resize((nw,nh),Image.Resampling.LANCZOS)
bg=im.getpixel((0,0))
out=Image.new("RGB",(tw,th),bg)
ox,oy=(tw-nw)//2,(th-nh)//2
out.paste(im,(ox,oy))
out.save(${JSON.stringify(dest)},format="PNG",optimize=True)
`,
  );
  const r = spawnSync("python3", [py], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`resize fallito ${dest}`);
  }
}

async function main() {
  const password = await ascDemoPassword();
  const browser = await chromium.launch({ headless: true });
  try {
    await captureSet(
      browser,
      "iPhone 14 Pro Max",
      OUT_IPHONE,
      1284,
      2778,
      password,
    );
    for (const f of SHOTS) {
      const src = join(OUT_IPHONE, f.file);
      const alt = join(OUT_IPHONE_ALT, f.file);
      mkdirSync(OUT_IPHONE_ALT, { recursive: true });
      resizePng(src, alt, 1242, 2688);
    }
    console.log("OK derive 1242x2688");
    await captureSet(
      browser,
      "iPad Pro 11",
      OUT_IPAD,
      2064,
      2752,
      password,
    );
  } finally {
    await browser.close();
  }
  console.log("\nScreenshot pronti in store/ios/screenshots/");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});