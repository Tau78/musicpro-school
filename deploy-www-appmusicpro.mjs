#!/usr/bin/env node
/**
 * Carica site-www/appmusicpro/ (+ appmusicpro.html) su www.musicproeventi.it
 * Uso: npm run deploy:www-appmusicpro
 * Env: FTP_HOST_WWW, WWW_FTP_USER, FTP_PASS_WWW (opz. WWW_FTP_REMOTE_PATH, default /)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ftp from "basic-ftp";
import dotenv from "dotenv";

const root = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(root, ".env") });

const FTP_HOST = (process.env.FTP_HOST_WWW || "www.musicproeventi.it").trim();
const FTP_USER = (process.env.WWW_FTP_USER || "").trim();
const FTP_PASS = (process.env.FTP_PASS_WWW || "").trim();
const REMOTE_PATH = (process.env.WWW_FTP_REMOTE_PATH || "/").trim() || "/";

const LOCAL_DIR = path.join(root, "site-www");
const FILES = [
  { local: path.join(LOCAL_DIR, "appmusicpro.html"), remote: "appmusicpro.html" },
  {
    local: path.join(LOCAL_DIR, "appmusicpro", "index.html"),
    remote: "appmusicpro/index.html",
  },
  {
    local: path.join(LOCAL_DIR, "appmusicpro", "badge-app-store-it.svg"),
    remote: "appmusicpro/badge-app-store-it.svg",
  },
  {
    local: path.join(LOCAL_DIR, "appmusicpro", "badge-google-play-it.png"),
    remote: "appmusicpro/badge-google-play-it.png",
  },
];

async function main() {
  if (!FTP_USER || !FTP_PASS) {
    console.error(
      "Mancano WWW_FTP_USER e FTP_PASS_WWW in .env — carica a mano site-www/appmusicpro/ su www.",
    );
    process.exit(1);
  }

  for (const file of FILES) {
    if (!fs.existsSync(file.local)) {
      console.error("File mancante:", file.local);
      process.exit(1);
    }
  }

  const client = new ftp.Client(60_000);
  try {
    console.log(`Connessione FTP ${FTP_HOST} come ${FTP_USER}…`);
    await client.access({
      host: FTP_HOST,
      user: FTP_USER,
      password: FTP_PASS,
      secure: false,
    });
    const base = REMOTE_PATH.replace(/\/?$/, "/");
    await client.ensureDir(`${base}appmusicpro`);
    for (const file of FILES) {
      const remote = base + file.remote;
      console.log(`→ ${remote}`);
      await client.uploadFrom(file.local, remote);
    }
    console.log("OK. Verifica: https://www.musicproeventi.it/appmusicpro/");
    console.log(
      "Home: aggiungi in index.html nel menu <a class=\"nav-cta nav-cta-app\" href=\"/appmusicpro/\">Scarica l'app</a> prima di Iscriviti.",
    );
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});