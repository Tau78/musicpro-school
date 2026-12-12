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
    console.log("OK insert+delete smoke row outbound_email_log");
  }

  const eventiUrl = (process.env.EVENTI_SUPABASE_URL ?? "")
    .trim()
    .replace(/\/$/, "");
  const eventiKey = (process.env.EVENTI_SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (insertTest && eventiUrl && eventiKey) {
    const eventi = createClient(eventiUrl, eventiKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const marker = `school-smoke-${Date.now()}`;
    const { data: ledgerId, error: reportErr } = await eventi.rpc(
      "service_report_workspace_smtp_sends",
      {
        p_source: "school",
        p_kind: "smoke",
        p_recipient_count: 1,
        p_status: "sent",
        p_error_snippet: null,
        p_metadata: { smoke: true, marker },
      },
    );
    if (reportErr) {
      console.error(
        "FAIL service_report_workspace_smtp_sends (governor Eventi deployato?):",
        reportErr.message,
      );
      process.exit(1);
    }
    const { data: ledgerRow, error: ledgerReadErr } = await eventi
      .from("workspace_smtp_ledger")
      .select("id, source, kind, status")
      .eq("id", ledgerId)
      .maybeSingle();
    if (ledgerReadErr || !ledgerRow || ledgerRow.source !== "school") {
      console.error(
        "FAIL workspace_smtp_ledger source=school:",
        ledgerReadErr?.message ?? JSON.stringify(ledgerRow),
      );
      process.exit(1);
    }
    console.log("OK workspace_smtp_ledger source=school", ledgerRow.id);
  } else if (insertTest) {
    console.warn(
      "SKIP ledger Eventi: EVENTI_SUPABASE_URL / EVENTI_SUPABASE_SERVICE_ROLE_KEY assenti nel .env locale",
    );
  }

  console.log("OK outbound_email_log RPC");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});