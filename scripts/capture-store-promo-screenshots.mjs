#!/usr/bin/env node
/**
 * Cattura sorgenti promo store (1080×1920) da produzione con nomi marketing realistici.
 * Output: docs/assets/school/store-promo-v1/sources/*.png
 */
import { createSign, createPrivateKey } from "node:crypto";
import { readFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { chromium, devices } from "../musicpro/node_modules/playwright/index.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx < 0) continue;
    const key = trimmed.slice(0, idx);
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(join(ROOT, "musicpro/.env"));
loadEnvFile(join(ROOT, "musicpro/.env.local"));

const SOURCES = join(ROOT, "docs/assets/school/store-promo-v1/sources");
const BASE =
  process.env.PLAYWRIGHT_BASE_URL?.replace(/\/$/, "") ||
  "https://school.musicproeventi.it";
const ASSOC_EMAIL = process.env.PLAYWRIGHT_ASSOCIATO_EMAIL;
const ASSOC_PASSWORD = process.env.PLAYWRIGHT_ASSOCIATO_PASSWORD;
const ADMIN_EMAIL = process.env.PLAYWRIGHT_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.PLAYWRIGHT_ADMIN_PASSWORD;
const REVIEW_EMAIL = "appstore.review@musicproeventi.it";

const CAPTURES = [
  {
    file: "01_dashboard.png",
    source: "play",
    playFile: "store/android/it-IT/images/phoneScreenshots/02-area-personale.png",
  },
  {
    file: "02_prenotazioni.png",
    path: "/prenotazioni",
    view: "associato",
    hook: "openBook",
  },
  {
    file: "03_pacchetti_lezioni.png",
    path: "/dashboard",
    view: "associato",
    login: "mauro",
    hook: "scrollPacks",
    fallbackPlay: "store/android/it-IT/images/phoneScreenshots/02-area-personale.png",
  },
  {
    file: "04_mie_prenotazioni.png",
    path: "/prenotazioni/mie",
    view: "associato",
  },
  {
    file: "05_pagamenti_nexi.png",
    path: "/dashboard/shop",
    view: "associato",
  },
  {
    file: "06_docenti.png",
    source: "play",
    playFile: "store/android/it-IT/images/phoneScreenshots/04-lezioni.png",
  },
  {
    file: "07_famiglie_tutori.png",
    path: "/dashboard/rette",
    view: "associato",
    login: "mauro",
  },
  {
    file: "08_mercatino.png",
    path: "/dashboard/market",
    view: "associato",
  },
  {
    file: "09_band.png",
    path: "/dashboard/band",
    view: "associato",
  },
  {
    file: "10_profilo.png",
    path: "/dashboard/impostazioni",
    view: "associato",
    login: "mauro",
  },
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
  if (!pwd) throw new Error("Password demo mancante — imposta ASC_DEMO_PASSWORD");
  return pwd;
}

async function resolveCredentials(auth = "associato", login = "playwright") {
  if (login === "mauro") {
    const email = process.env.TEST_ASSOCIATO_MAURO_EMAIL?.trim();
    const password = process.env.TEST_ASSOCIATO_MAURO_PASSWORD?.trim();
    if (email && password) return { email, password };
  }
  if (process.env.ASC_DEMO_PASSWORD?.trim() && login === "review") {
    return { email: REVIEW_EMAIL, password: process.env.ASC_DEMO_PASSWORD.trim() };
  }
  if (auth === "admin" && ADMIN_EMAIL && ADMIN_PASSWORD) {
    return { email: ADMIN_EMAIL, password: ADMIN_PASSWORD };
  }
  if (ASSOC_EMAIL && ASSOC_PASSWORD) {
    return { email: ASSOC_EMAIL, password: ASSOC_PASSWORD };
  }
  return { email: REVIEW_EMAIL, password: await ascDemoPassword() };
}

async function login(page, auth = "associato", login = "playwright") {
  const { email, password } = await resolveCredentials(auth, login);
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).first().fill(password);
  await page.getByRole("button", { name: /^Accedi$/i }).click();
  await page.waitForURL(/\/(dashboard|onboarding|lezioni|admin)/, { timeout: 60_000 });
}

async function ensureUiView(page, view) {
  await page.evaluate(async (v) => {
    await fetch("/api/ui-view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ view: v }),
    });
  }, view);
  const labels = {
    associato: /^Associato$/,
    docente: /^Docente$/,
    amministratore: /^Amministratore$/,
  };
  const pattern = labels[view];
  if (pattern) {
    const btn = page.getByRole("button", { name: pattern });
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(500);
    }
  }
}

function applyMarketingCopy(page) {
  return page.evaluate(() => {
    const rules = [
      [/Sala test lezioni/gi, "Sala Prova A"],
      [/Ciao,\s*Demo\b/gi, "Ciao, Marco"],
      [/Ciao,\s*Playwright/gi, "Ciao, Marco"],
      [/Ciao,\s*Mauro/gi, "Ciao, Marco"],
      [/Playwright Associato Test/g, "Marco Rossi"],
      [/\bPlaywright\b/g, "Marco"],
      [/\bDemo DocenteStore\b/g, "Marco Bianchi"],
      [/\bAlfa Demo\b/gi, "Luca Rossi"],
      [/\bAlfa DemoAllievo\b/gi, "Luca Rossi"],
      [/\bBeta Demo\b/gi, "Sara Bianchi"],
      [/\bBeta DemoAllievo\b/gi, "Sara Bianchi"],
      [/\bplaywright\.associato\b/gi, "marco.rossi"],
    ];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
    );
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      let t = node.textContent || "";
      if (!t.trim()) continue;
      for (const [re, rep] of rules) {
        t = t.replace(re, rep);
      }
      if (t !== node.textContent) node.textContent = t;
    }
    for (const el of document.querySelectorAll("input, textarea")) {
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        let v = el.value;
        for (const [re, rep] of rules) v = v.replace(re, rep);
        if (v !== el.value) el.value = v;
      }
    }
  });
}

async function runHook(page, hook) {
  if (hook === "openBook") {
    const add = page.getByRole("button", { name: /aggiungi prenotazione/i });
    if (await add.isVisible().catch(() => false)) {
      await add.click();
      await page.waitForTimeout(900);
    }
    const sala = page.getByRole("button", { name: /verde|rossa|arancio|prova/i }).first();
    if (await sala.isVisible().catch(() => false)) {
      await sala.click().catch(() => {});
      await page.waitForTimeout(400);
    }
    return false;
  }
  if (hook === "scrollPacks") {
    const pack = page.getByText(/avanzamento pacchetto|pacchetti lezione|\/\s*4/i).first();
    if (await pack.isVisible().catch(() => false)) {
      await pack.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      return false;
    }
    return true; // needs fallback
  }
}

function padTo1080x1920(src, dest) {
  const py = `
from PIL import Image
im = Image.open(${JSON.stringify(src)}).convert("RGB")
w, h = im.size
target_w = round(h * 9 / 16)
if target_w > w:
    left = (target_w - w) // 2
    out = Image.new("RGB", (target_w, h))
    src_px = im.load()
    dst_px = out.load()
    for y in range(h):
        edge = src_px[min(3, w - 1), y]
        for x in range(target_w):
            if left <= x < left + w:
                dst_px[x, y] = src_px[x - left, y]
            else:
                dst_px[x, y] = edge
    im = out
im.resize((1080, 1920), Image.Resampling.LANCZOS).save(${JSON.stringify(dest)}, "PNG", optimize=True)
print("pad", ${JSON.stringify(dest)})
`;
  const r = spawnSync("python3", ["-c", py], { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`pad fallito ${dest}`);
  }
  process.stdout.write(r.stdout);
}

/** Post-process PIL per testo residuo (OCR-safe) su PNG già catturati. */
function pillowMarketingNames(src) {
  const py = join(ROOT, "scripts", "sanitize-promo-screenshot-text.py");
  spawnSync("python3", [py, src], { encoding: "utf8", stdio: "inherit" });
}

async function main() {
  const onlyFrom = process.argv[2]?.replace(/^--from=/, "");
  mkdirSync(SOURCES, { recursive: true });

  const device = devices["iPhone 14 Pro Max"];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    ...device,
    locale: "it-IT",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  let currentLoginKey = null;

  const queue = onlyFrom
    ? CAPTURES.filter((c) => c.file.startsWith(onlyFrom))
    : CAPTURES;

  for (const cap of queue) {
    const out = join(SOURCES, cap.file);

    if (cap.source === "play" && cap.playFile) {
      const playSrc = join(ROOT, cap.playFile);
      if (!existsSync(playSrc)) {
        throw new Error(`Manca screenshot Play: ${playSrc}`);
      }
      copyFileSync(playSrc, out);
      pillowMarketingNames(out);
      console.log("OK", cap.file, "(play capture)");
      continue;
    }

    const auth = cap.auth || "associato";
    const loginKind = cap.login || "playwright";
    const loginKey = `${auth}:${loginKind}`;
    if (loginKey !== currentLoginKey) {
      await context.clearCookies();
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      await login(page, auth, loginKind);
      currentLoginKey = loginKey;
    }
    await ensureUiView(page, cap.view);
    await page.goto(`${BASE}${cap.path}`, {
      waitUntil: "networkidle",
      timeout: 90_000,
    });
    let needsFallback = false;
    if (cap.hook) needsFallback = (await runHook(page, cap.hook)) === true;
    if (needsFallback && cap.fallbackPlay) {
      const fb = join(ROOT, cap.fallbackPlay);
      if (existsSync(fb)) {
        copyFileSync(fb, out);
        pillowMarketingNames(out);
        console.log("OK", cap.file, "(fallback play)");
        continue;
      }
    }
    await applyMarketingCopy(page);
    await page.waitForTimeout(350);
    const tmp = join(SOURCES, `.tmp-${cap.file}`);
    await page.screenshot({ path: tmp, type: "png", animations: "disabled", fullPage: false });
    padTo1080x1920(tmp, out);
    pillowMarketingNames(out);
    console.log("OK", cap.file);
  }

  await browser.close();
  console.log("\nSorgenti in", SOURCES);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});