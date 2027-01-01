#!/usr/bin/env node
/**
 * Segna quote associative pagate al 1 gennaio per anno fiscale.
 * Backfill dagli anni mancanti (da enrolled_at o primo anno in settings) fino a targetYear.
 *
 *   node scripts/mark-quotas-paid-jan1.mjs           # dry-run
 *   node scripts/mark-quotas-paid-jan1.mjs --write
 */
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(rootDir, "musicpro", ".env") });
dotenv.config({ path: path.join(rootDir, ".env") });

const {
  getSupabase,
  loadMemberLookup,
  resolveMemberIdFromQuoteName,
  upsertBatched,
} = require("./migrate-from-sheets/supabase-client.js");

const TARGET_YEAR = 2027;

const REQUEST_NAMES = [
  "Mauro Andreoni",
  "Valentina Bellu",
  "Dario Sgueglia",
  "Marco Facciolo",
  "Leonardo Bruzza",
  "Davide Garbarino",
  "Andrea Quarantelli",
  "Marco Pendola",
  "Nicola Stiaccini",
  "Josè Del Castillo",
  "Anna Forloni",
  "Andrea Devoti",
  "Jessica Sturlese",
];

function paidAtForYear(year) {
  return `${year}-01-01T12:00:00+01:00`;
}

function enrollmentStartYear(member) {
  if (member.enrolled_at) {
    const y = Number(String(member.enrolled_at).slice(0, 4));
    if (Number.isInteger(y) && y >= 2000) return y;
  }
  if (member.created_at) {
    const y = Number(String(member.created_at).slice(0, 4));
    if (Number.isInteger(y) && y >= 2000) return y;
  }
  return TARGET_YEAR;
}

async function loadSettings(supabase) {
  const { data, error } = await supabase
    .from("annual_quota_settings")
    .select("fiscal_year, amount_eur")
    .order("fiscal_year", { ascending: true });
  if (error) throw new Error(error.message);
  const map = new Map();
  for (const row of data || []) {
    map.set(row.fiscal_year, Number(row.amount_eur));
  }
  return map;
}

function amountForYear(settings, year) {
  if (settings.has(year)) return settings.get(year);
  const sorted = [...settings.keys()].sort((a, b) => a - b);
  const prior = sorted.filter((y) => y <= year).pop();
  if (prior != null) return settings.get(prior);
  return 15;
}

async function main() {
  const write = process.argv.includes("--write");
  const supabase = getSupabase();
  const lookup = await loadMemberLookup();
  const settings = await loadSettings(supabase);

  const minSettingYear =
    settings.size > 0 ? Math.min(...settings.keys()) : TARGET_YEAR;

  const resolved = new Map();
  const unresolved = [];

  for (const name of REQUEST_NAMES) {
    const hit = resolveMemberIdFromQuoteName(lookup, name);
    if (!hit?.id) {
      unresolved.push(name);
      continue;
    }
    if (!resolved.has(hit.id)) {
      resolved.set(hit.id, { name, matchType: hit.matchType });
    }
  }

  const allowMissing = process.argv.includes("--allow-missing");
  if (unresolved.length) {
    console.warn("Nomi non trovati in anagrafica:", unresolved.join(", "));
    if (!allowMissing) {
      console.error("Aggiungi socio o usa --allow-missing per i restanti.");
      process.exit(1);
    }
  }

  const memberIds = [...resolved.keys()];
  const { data: members, error: membErr } = await supabase
    .from("members")
    .select("id, first_name, last_name, enrolled_at, created_at")
    .in("id", memberIds);
  if (membErr) throw new Error(membErr.message);

  const { data: existing, error: exErr } = await supabase
    .from("member_annual_quotas")
    .select("member_id, fiscal_year, paid_at")
    .in("member_id", memberIds);
  if (exErr) throw new Error(exErr.message);

  const existingMap = new Map();
  for (const row of existing || []) {
    existingMap.set(`${row.member_id}|${row.fiscal_year}`, row.paid_at);
  }

  const rows = [];
  for (const m of members || []) {
    const label = `${m.first_name} ${m.last_name}`.trim();
    const start = Math.min(enrollmentStartYear(m), minSettingYear, TARGET_YEAR);
    for (let year = start; year <= TARGET_YEAR; year += 1) {
      const key = `${m.id}|${year}`;
      const hadPaid = existingMap.get(key);
      const amount = amountForYear(settings, year);
      rows.push({
        member_id: m.id,
        fiscal_year: year,
        paid_at: paidAtForYear(year),
        amount_paid_eur: amount,
        amount_due_eur: amount,
        notes: `Segnato pagato staff ${TARGET_YEAR}-01-01${hadPaid ? " (aggiornato)" : ""}`,
      });
    }
    console.log(
      `${label}: anni ${start}–${TARGET_YEAR} (${TARGET_YEAR - start + 1} righe)`,
    );
  }

  console.log(`\nTotale righe upsert: ${rows.length}`);
  if (!write) {
    console.log("Dry-run. Riesegui con --write per applicare.");
    return;
  }

  const result = await upsertBatched(
    "member_annual_quotas",
    rows,
    "member_id,fiscal_year",
    false,
  );
  console.log(`Scritte: ${result.count}`);

  for (const id of memberIds) {
    const { data: ok, error } = await supabase.rpc("member_quota_ok", {
      p_member_id: id,
      p_fiscal_year: TARGET_YEAR,
    });
    if (error) throw new Error(error.message);
    const m = members.find((x) => x.id === id);
    const label = m ? `${m.first_name} ${m.last_name}` : id;
    console.log(`  member_quota_ok ${TARGET_YEAR} ${label}: ${ok ? "sì" : "NO"}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});