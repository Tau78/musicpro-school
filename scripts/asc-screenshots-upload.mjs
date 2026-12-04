#!/usr/bin/env node
/**
 * Carica screenshot PNG su App Store Connect (versione iOS editabile).
 * Sostituisce gli shot esistenti per ogni appScreenshotSet.
 *
 * Uso:
 *   node scripts/asc-screenshots-upload.mjs
 *   node scripts/asc-screenshots-upload.mjs --dry-run
 */
import { createSign, createPrivateKey } from "node:crypto";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename } from "node:path";

const REPO = join(import.meta.dirname, "..");
const KEY_DIR = join(homedir(), ".app-store/asc-api");
const KEY_ENV = join(KEY_DIR, "key.env");
const APP_ID = process.env.ASC_APP_ID || "6806407450";
const API = "https://api.appstoreconnect.apple.com";
const DRY = process.argv.includes("--dry-run");

// Solo i 5 shot canonici (evita file temporanei in cartella).
const SHOT_NAMES = [
  "01-accedi.png",
  "02-area-personale.png",
  "03-prenotazioni.png",
  "04-lezioni.png",
  "05-prenota-sala.png",
];

const DISPLAY_DIRS = {
  APP_IPHONE_65: join(REPO, "store/ios/screenshots/1284x2778"),
  APP_IPAD_PRO_3GEN_129: join(REPO, "store/ios/screenshots/ipad-13-2064x2752"),
};

function loadEnv() {
  const out = {};
  if (!existsSync(KEY_ENV)) return out;
  for (const line of readFileSync(KEY_ENV, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
  return out;
}

const env = loadEnv();
const KEY_ID = process.env.ASC_KEY_ID || env.ASC_KEY_ID || "";
const ISSUER = process.env.ASC_ISSUER_ID || env.ASC_ISSUER_ID || "";
const KEY_PATH =
  process.env.ASC_KEY_PATH ||
  env.ASC_KEY_PATH ||
  join(KEY_DIR, `AuthKey_${KEY_ID}.p8`);

if (!KEY_ID || !ISSUER || !existsSync(KEY_PATH)) {
  console.error("Manca ~/.app-store/asc-api/key.env o AuthKey .p8");
  process.exit(1);
}

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

function token() {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: KEY_ID, typ: "JWT" };
  const payload = {
    iss: ISSUER,
    iat: now,
    exp: now + 18 * 60,
    aud: "appstoreconnect-v1",
  };
  const data = `${b64url(header)}.${b64url(payload)}`;
  const key = createPrivateKey(readFileSync(KEY_PATH));
  const sign = createSign("SHA256");
  sign.update(data);
  sign.end();
  const sig = sign.sign({ key, dsaEncoding: "ieee-p1363" });
  return `${data}.${sig.toString("base64url")}`;
}

async function req(method, path, body, rawBody) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${token()}`,
      Accept: "application/json",
      ...(body && !rawBody ? { "Content-Type": "application/json" } : {}),
      ...(rawBody?.headers ?? {}),
    },
    body: rawBody?.data ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${method} ${path} ${res.status} ${text.slice(0, 1200)}`);
  }
  return text ? JSON.parse(text) : {};
}

function listPngs(dir) {
  if (!existsSync(dir)) return [];
  return SHOT_NAMES.filter((f) => existsSync(join(dir, f))).map((f) =>
    join(dir, f),
  );
}

async function editableVersion() {
  const versions = await req(
    "GET",
    `/v1/apps/${APP_ID}/appStoreVersions?filter[platform]=IOS&limit=15`,
  );
  const prefer = process.env.ASC_VERSION_STRING?.trim();
  if (prefer) {
    const row = (versions.data ?? []).find(
      (v) => v.attributes?.versionString === prefer,
    );
    if (row) return row;
    throw new Error(`Versione ${prefer} non trovata su ASC`);
  }
  const states = [
    "PREPARE_FOR_SUBMISSION",
    "DEVELOPER_REJECTED",
    "METADATA_REJECTED",
    "WAITING_FOR_REVIEW",
    "IN_REVIEW",
    "PENDING_APPLE_RELEASE",
  ];
  let row = (versions.data ?? []).find((v) =>
    states.includes(v.attributes?.appStoreState),
  );
  if (!row) {
    row = (versions.data ?? []).find(
      (v) => v.attributes?.appStoreState === "READY_FOR_SALE",
    );
  }
  if (!row) throw new Error("Nessuna versione iOS editabile trovata");
  return row;
}

async function itLocalization(versionId) {
  const locs = await req(
    "GET",
    `/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations?limit=20`,
  );
  const it = (locs.data ?? []).find((l) =>
    l.attributes?.locale?.startsWith("it"),
  );
  if (!it) throw new Error("Manca localizzazione it");
  return it;
}

async function screenshotSet(localizationId, displayType) {
  const sets = await req(
    "GET",
    `/v1/appStoreVersionLocalizations/${localizationId}/appScreenshotSets?filter[screenshotDisplayType]=${displayType}&limit=5`,
  );
  let set = (sets.data ?? [])[0];
  if (set) return set;
  const created = await req("POST", "/v1/appScreenshotSets", {
    data: {
      type: "appScreenshotSets",
      attributes: { screenshotDisplayType: displayType },
      relationships: {
        appStoreVersionLocalization: {
          data: { type: "appStoreVersionLocalizations", id: localizationId },
        },
      },
    },
  });
  return created.data;
}

async function deleteExisting(setId) {
  const shots = await req(
    "GET",
    `/v1/appScreenshotSets/${setId}/appScreenshots?limit=50`,
  );
  for (const shot of shots.data ?? []) {
    if (DRY) {
      console.log("  [dry-run] delete", shot.attributes?.fileName);
      continue;
    }
    await req("DELETE", `/v1/appScreenshots/${shot.id}`);
  }
}

async function uploadOne(setId, filePath) {
  const buf = readFileSync(filePath);
  const fileName = basename(filePath);
  if (DRY) {
    console.log(`  [dry-run] upload ${fileName} (${buf.length} bytes)`);
    return;
  }
  const created = await req("POST", "/v1/appScreenshots", {
    data: {
      type: "appScreenshots",
      attributes: { fileName, fileSize: buf.length },
      relationships: {
        appScreenshotSet: { data: { type: "appScreenshotSets", id: setId } },
      },
    },
  });
  const id = created.data.id;
  const ops = created.data.attributes?.uploadOperations ?? [];
  for (const op of ops) {
    const start = op.offset ?? 0;
    const len = op.length ?? buf.length;
    const chunk = buf.subarray(start, start + len);
    const headers = {};
    for (const h of op.requestHeaders ?? []) {
      headers[h.name] = h.value;
    }
    const putRes = await fetch(op.url, {
      method: op.method || "PUT",
      headers,
      body: chunk,
    });
    if (!putRes.ok) {
      const t = await putRes.text();
      throw new Error(`Upload S3 fallito ${putRes.status} ${t.slice(0, 400)}`);
    }
  }
  await req("PATCH", `/v1/appScreenshots/${id}`, {
    data: {
      type: "appScreenshots",
      id,
      attributes: { uploaded: true, sourceFileChecksum: created.data.attributes?.sourceFileChecksum },
    },
  });
  console.log("  OK", fileName);
}

async function syncDisplayType(localizationId, displayType, dir) {
  const files = listPngs(dir);
  if (!files.length) {
    console.log(`SKIP ${displayType}: nessun PNG in ${dir}`);
    return;
  }
  console.log(`\n${displayType} (${files.length} file)`);
  const set = await screenshotSet(localizationId, displayType);
  await deleteExisting(set.id);
  for (const f of files) {
    await uploadOne(set.id, f);
  }
}

async function main() {
  const ver = await editableVersion();
  console.log(
    "Versione:",
    ver.attributes.versionString,
    ver.attributes.appStoreState,
    DRY ? "(dry-run)" : "",
  );
  const it = await itLocalization(ver.id);
  for (const [displayType, dir] of Object.entries(DISPLAY_DIRS)) {
    await syncDisplayType(it.id, displayType, dir);
  }
  console.log("\n=== Screenshot caricati su ASC (non è Submit for Review) ===");
  console.log(
    "Verifica in App Store Connect → 1.1.0 → Media. Per pubblicare in store serve invio metadati se richiesto.",
  );
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});