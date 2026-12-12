#!/usr/bin/env node
/**
 * Smoke: tabella outbound_email_log + RPC finestra Google.
 * --insert-test: inserisce una riga fittizia (provider resend, kind smoke) e la cancella.
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const insertTest = process.argv.includes("--insert-test");

async function main() {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    console.error("Mancano credenziali Supabase School nel .env");
    process.exit(1);
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: rpcError } = await client.rpc(
    "admin_outbound_email_google_window_stats",
    { p_ref: new Date().toISOString() },
  );
  if (rpcError) {
    console.error("FAIL admin_outbound_email_google_window_stats:", rpcError.message);
    process.exit(1);
  }

  if (insertTest) {
    const marker = `smoke-${Date.now()}@sandbox.musicpro.local`;
    const { data: row, error: insErr } = await client
      .from("outbound_email_log")
      .insert({
        provider: "resend",
        status: "sent",
        kind: "smoke",
        recipient_email: marker,
        cc_count: 0,
        subject: "smoke outbound_email_log",
        sent_at: new Date().toISOString(),
        metadata: { smoke: true },
      })
      .select("id")
      .single();

    if (insErr) {
      console.error("FAIL insert smoke row:", insErr.message);
      process.exit(1);
    }

    await client.from("outbound_email_log").delete().eq("id", row.id);
    console.log("OK insert+delete smoke row");
  }

  console.log("OK outbound_email_log RPC");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});