#!/usr/bin/env node
/**
 * Collega auth + ruolo segreteria per account staff (es. PC Valentina).
 * Uso: node scripts/pc-valentina/setup-segreteria-user.mjs valentinabellu82@gmail.com
 * Env: musicpro/.env (SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_URL)
 * Scrive password generata in scripts/pc-valentina/.credentials.local (gitignored).
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const envPath = path.join(ROOT, "musicpro/.env");
const credPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  ".credentials.local",
);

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

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Uso: node scripts/pc-valentina/setup-segreteria-user.mjs <email>");
  process.exit(1);
}

const env = loadEnv(envPath);
const url = (env.get("NEXT_PUBLIC_SUPABASE_URL") || env.get("SUPABASE_URL") || "").replace(
  /\/$/,
  "",
);
const serviceKey = env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

if (!url || !serviceKey) {
  console.error("Mancano SUPABASE_* in musicpro/.env");
  process.exit(1);
}

const password =
  process.env.SEGRETERIA_SETUP_PASSWORD?.trim() ||
  `MpSch${randomBytes(5).toString("hex")}!`;

async function api(method, pathSuffix, body) {
  const res = await fetch(`${url}${pathSuffix}`, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: method === "POST" ? "return=representation" : undefined,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${method} ${pathSuffix} → ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function findAuthUserByEmail(targetEmail) {
  const normalized = targetEmail.trim().toLowerCase();
  let page = 1;
  while (page <= 20) {
    const data = await api("GET", `/auth/v1/admin/users?page=${page}&per_page=200`);
    const users = data?.users ?? [];
    const match = users.find((u) => (u.email ?? "").trim().toLowerCase() === normalized);
    if (match) return match;
    if (users.length < 200) break;
    page += 1;
  }
  return null;
}

async function grantSegreteria(memberId) {
  const existing = await api(
    "GET",
    `/rest/v1/member_roles?member_id=eq.${memberId}&role=eq.segreteria&select=id,revoked_at`,
  );
  if (existing?.[0]?.revoked_at == null && existing?.[0]?.id) {
    return "segreteria già attiva";
  }
  if (existing?.[0]?.id) {
    await api("PATCH", `/rest/v1/member_roles?id=eq.${existing[0].id}`, {
      revoked_at: null,
      granted_at: new Date().toISOString(),
    });
    return "ruolo segreteria ripristinato";
  }
  await api("POST", "/rest/v1/member_roles", {
    member_id: memberId,
    role: "segreteria",
  });
  return "ruolo segreteria assegnato";
}

async function main() {
  const members = await api(
    "GET",
    `/rest/v1/members?email=ilike.${encodeURIComponent(email)}&select=id,email,user_id,first_name,last_name`,
  );
  let member = members?.find((m) => (m.email ?? "").trim().toLowerCase() === email);
  if (!member && members?.length === 1) member = members[0];

  if (!member) {
    console.error(`Nessun record members con email ${email}. Creare anagrafica da admin prima.`);
    process.exit(2);
  }

  let authUser = await findAuthUserByEmail(email);
  if (authUser) {
    await api("PUT", `/auth/v1/admin/users/${authUser.id}`, {
      password,
      email_confirm: true,
    });
    console.log(`Auth esistente, password aggiornata (${authUser.id})`);
  } else {
    authUser = await api("POST", "/auth/v1/admin/users", {
      email,
      password,
      email_confirm: true,
    });
    const userId = authUser.id ?? authUser.user?.id;
    console.log(`Auth creato (${userId})`);
    authUser = { id: userId };
  }

  if (member.user_id !== authUser.id) {
    await api("PATCH", `/rest/v1/members?id=eq.${member.id}`, {
      user_id: authUser.id,
      email,
    });
    console.log("members.user_id collegato");
  }

  console.log(await grantSegreteria(member.id));

  const credLines = [
    `# generato ${new Date().toISOString()} — non committare`,
    `EMAIL=${email}`,
    `PASSWORD=${password}`,
    `MEMBER_ID=${member.id}`,
    `LOGIN_URL=https://school.musicproeventi.it/login`,
    `ADMIN_URL=https://school.musicproeventi.it/admin`,
  ].join("\n");
  fs.writeFileSync(credPath, `${credLines}\n`, { mode: 0o600 });
  console.log(`Credenziali scritte in ${credPath} (solo locale).`);
  console.log(`Member: ${member.first_name ?? ""} ${member.last_name ?? ""} (${member.id})`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});