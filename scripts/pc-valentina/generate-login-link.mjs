#!/usr/bin/env node
/**
 * Genera action_link Supabase (one-shot) per aprire Chrome sul PC e fissare la sessione.
 * Uso: node scripts/pc-valentina/generate-login-link.mjs [email] [redirect]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const envPath = path.join(ROOT, "musicpro/.env");

function loadEnv(file) {
  const map = new Map();
  if (!fs.existsSync(file)) return map;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx < 0) continue;
    map.set(trimmed.slice(0, idx), trimmed.slice(idx + 1));
  }
  return map;
}

const email = (process.argv[2] || "valentinabellu82@gmail.com").trim();
const redirect =
  process.argv[3] || "https://school.musicproeventi.it/admin";

const env = loadEnv(envPath);
const url = (env.get("NEXT_PUBLIC_SUPABASE_URL") || env.get("SUPABASE_URL") || "").replace(
  /\/$/,
  "",
);
const key = env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

if (!url || !key) {
  console.error("Mancano credenziali Supabase in musicpro/.env");
  process.exit(1);
}

const res = await fetch(`${url}/auth/v1/admin/generate_link`, {
  method: "POST",
  headers: {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    type: "magiclink",
    email,
    options: { redirect_to: redirect },
  }),
});

const data = await res.json();
if (!res.ok || !data.action_link) {
  console.error("generate_link fallito:", JSON.stringify(data).slice(0, 400));
  process.exit(1);
}

const outPath = process.argv[4] || path.join(path.dirname(fileURLToPath(import.meta.url)), ".login-link.txt");
fs.writeFileSync(outPath, data.action_link, { mode: 0o600 });
console.log(`Link scritto in ${outPath} (non committare).`);