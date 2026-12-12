#!/usr/bin/env node
/**
 * Report invii School nella finestra quota Google (9→9 Roma ≈ midnight America/Los_Angeles).
 *
 * Usage:
 *   npm run report:google-smtp-window
 *   npm run report:google-smtp-window -- --ref=2026-12-12T10:00:00+01:00
 *   npm run report:google-smtp-window -- --window-end=2026-12-12T08:00:00Z
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

function parseArgs(argv) {
  let ref = null;
  let windowEnd = null;
  for (const arg of argv) {
    if (arg.startsWith("--ref=")) ref = arg.slice("--ref=".length);
    if (arg.startsWith("--window-end=")) windowEnd = arg.slice("--window-end=".length);
  }
  return { ref, windowEnd };
}

function refFromWindowEnd(isoEnd) {
  const end = new Date(isoEnd);
  if (Number.isNaN(end.getTime())) {
    throw new Error(`window-end non valido: ${isoEnd}`);
  }
  return new Date(end.getTime() - 60_000).toISOString();
}

async function main() {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    console.error(
      "Serve NEXT_PUBLIC_SUPABASE_URL (o SUPABASE_URL) e SUPABASE_SERVICE_ROLE_KEY nel .env",
    );
    process.exit(1);
  }

  const { ref, windowEnd } = parseArgs(process.argv.slice(2));
  const pRef = ref
    ? new Date(ref).toISOString()
    : windowEnd
      ? refFromWindowEnd(windowEnd)
      : new Date().toISOString();

  if (ref && Number.isNaN(new Date(ref).getTime())) {
    console.error(`--ref non valido: ${ref}`);
    process.exit(1);
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.rpc(
    "admin_outbound_email_google_window_stats",
    { p_ref: pRef },
  );

  if (error) {
    console.error("RPC fallita (migration 158 applicata?):", error.message);
    process.exit(1);
  }

  console.log(JSON.stringify(data, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});