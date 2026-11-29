#!/usr/bin/env node
/**
 * Crea (o riusa) calendario Google "Sala test lezioni" sul service account
 * e lo condivide con musicproeventi@gmail.com.
 *
 * Usage: node scripts/create-sandbox-lesson-calendar.mjs
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleAuth } from "google-auth-library";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const keyPath =
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON ??
  join(root, "musicpro/musicpro-eventi-74d8ea3fa531.json");
const SHARE_WITH = "musicproeventi@gmail.com";
const CAL_SUMMARY = "MusicPro — Sala test lezioni (sandbox)";
const SCOPES = ["https://www.googleapis.com/auth/calendar"];

async function gapi(auth, path, opts = {}) {
  const client = await auth.getClient();
  const res = await client.request({
    url: `https://www.googleapis.com/calendar/v3${path}`,
    method: opts.method ?? "GET",
    data: opts.body,
    headers: opts.headers,
  });
  return res.data;
}

async function main() {
  const auth = new GoogleAuth({
    keyFile: keyPath,
    scopes: SCOPES,
  });

  const list = await gapi(auth, "/users/me/calendarList");
  const existing = (list.items ?? []).find(
    (c) => c.summary === CAL_SUMMARY || c.summary?.includes("Sala test lezioni"),
  );

  let calendarId;
  if (existing?.id) {
    calendarId = existing.id;
    console.log(`OK calendario esistente: ${calendarId}`);
  } else {
    const created = await gapi(auth, "/calendars", {
      method: "POST",
      body: {
        summary: CAL_SUMMARY,
        description:
          "Sala sandbox lezioni MusicPro School — creato automaticamente; condiviso con musicproeventi@gmail.com",
        timeZone: "Europe/Rome",
      },
    });
    calendarId = created.id;
    console.log(`OK calendario creato: ${calendarId}`);
  }

  const acls = await gapi(auth, `/calendars/${encodeURIComponent(calendarId)}/acl`);
  const hasShare = (acls.items ?? []).some(
    (a) => a.scope?.type === "user" && a.scope?.value === SHARE_WITH,
  );
  if (!hasShare) {
    await gapi(auth, `/calendars/${encodeURIComponent(calendarId)}/acl`, {
      method: "POST",
      body: {
        role: "owner",
        scope: { type: "user", value: SHARE_WITH },
      },
    });
    console.log(`OK condiviso con ${SHARE_WITH} (owner)`);
  } else {
    console.log(`OK già condiviso con ${SHARE_WITH}`);
  }

  console.log(JSON.stringify({ calendarId, summary: CAL_SUMMARY }, null, 2));
}

main().catch((err) => {
  console.error("FAIL:", err.message ?? err);
  process.exit(1);
});