#!/usr/bin/env node
/**
 * Rinomina profilo Chrome e rimuove account Google "Il Cervellone" dal browser
 * (il login School resta email/password su school.musicproeventi.it; Drive desktop e separato).
 * Uso: node patch-chrome-profile-segreteria.mjs <path/to/Preferences>
 */
import fs from "node:fs";

const prefsPath = process.argv[2];
if (!prefsPath || !fs.existsSync(prefsPath)) {
  console.error("Uso: node patch-chrome-profile-segreteria.mjs <Preferences>");
  process.exit(1);
}

const raw = fs.readFileSync(prefsPath, "utf8");
const prefs = JSON.parse(raw);

if (!prefs.profile) prefs.profile = {};
prefs.profile.name = "Valentina";

if (!prefs.signin) prefs.signin = {};
prefs.signin.allowed = false;

if (Array.isArray(prefs.account_info)) {
  const before = prefs.account_info.length;
  prefs.account_info = [];
  console.log(`account_info Google rimossi: ${before} -> 0`);
}

if (prefs.gaia_cookie) {
  delete prefs.gaia_cookie.last_list_accounts_binary_data;
}

fs.writeFileSync(prefsPath, JSON.stringify(prefs));
console.log("Profilo Chrome: nome Valentina, account Cervellone rimosso dal browser.");