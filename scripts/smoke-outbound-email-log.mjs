#!/usr/bin/env node
/**
 * Smoke: tabella outbound_email_log + RPC finestra Google.
 * --insert-test: inserisce una riga fittizia (provider resend, kind smoke) e la cancella.
 *
 * School: SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 * Eventi (ledger): solo EVENTI_SUPABASE_URL + EVENTI_SUPABASE_SERVICE_ROLE_KEY
 * (NON riusare SUPABASE_URL School → ref mlsiagbrejjylqvcnfbe).
 */
import { config, parse } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

config();

const insertTest = process.argv.includes("--insert-test");

function resolveEventiCreds() {
  let url = (process.env.EVENTI_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  let key = (process.env.EVENTI_SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (url && key) return { url, key };

  const fallbackPath =
    process.env.EVENTI_ENV_FILE?.trim() ||
    "/Users/mauroandreoni/APP Eventi da GAS/musicpro-eventi-app/apps/headless/.env";
  if (!existsSync(fallbackPath)) return { url: "", key: "" };

  const parsed = parse(readFileSync(fallbackPath, "utf8"));
  url = (
    parsed.EVENTI_SUPABASE_URL ||
    parsed.SUPABASE_URL ||
    parsed.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  key = (
    parsed.EVENTI_SUPABASE_SERVICE_ROLE_KEY ||
    parsed.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  return { url, key };
}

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

  const { url: eventiUrl, key: eventiKey } = resolveEventiCreds();
  if (insertTest && eventiUrl && eventiKey) {
    if (!eventiUrl.includes("fvxdghqpavdcohczrvsc")) {
      console.error(
        "FAIL EVENTI_SUPABASE_URL non punta a fvxdghqpavdcohczrvsc:",
        eventiUrl,
      );
      process.exit(1);
    }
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
      "SKIP ledger Eventi: imposta EVENTI_SUPABASE_* nel .env School oppure EVENTI_ENV_FILE verso headless Eventi",
    );
  }

  console.log("OK outbound_email_log RPC");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});