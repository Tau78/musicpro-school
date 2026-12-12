import { createClient } from "@supabase/supabase-js";

import type { Database, Json } from "./types/database";

export type OutboundEmailProvider = "google_smtp" | "resend" | "skipped";
export type OutboundEmailStatus = "sent" | "failed";

export type RecordOutboundEmailInput = {
  provider: OutboundEmailProvider;
  status: OutboundEmailStatus;
  kind: string;
  to: string[];
  ccCount?: number;
  subject: string;
  errorMessage?: string;
  smtpMode?: "oauth" | "password";
  metadata?: Record<string, unknown>;
};

export function parseSmtpErrorCode(message: string | undefined): string | null {
  if (!message) return null;
  const match = message.match(/\b((?:550|421|452|554)-[\d.]+)/);
  return match?.[1] ?? null;
}

function truncateText(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function serviceSupabase() {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Best-effort: non blocca l'invio email se il log fallisce. */
export function recordOutboundEmail(input: RecordOutboundEmailInput): void {
  const client = serviceSupabase();
  if (!client) return;

  const primaryTo =
    input.to.map((e) => e.trim()).find((e) => e.length > 0) ?? "(none)";
  const errorMessage = input.errorMessage?.trim() || null;
  const sentAt = input.status === "sent" ? new Date().toISOString() : null;

  void (async () => {
    try {
      const { error } = await client.from("outbound_email_log").insert({
        provider: input.provider,
        status: input.status,
        kind: truncateText(input.kind || "unknown", 80),
        recipient_email: truncateText(primaryTo, 320),
        cc_count: Math.max(0, input.ccCount ?? 0),
        subject: truncateText(input.subject, 500),
        error_code: parseSmtpErrorCode(errorMessage ?? undefined),
        error_message: errorMessage ? truncateText(errorMessage, 2000) : null,
        smtp_mode: input.smtpMode ?? null,
        sent_at: sentAt,
        metadata: (input.metadata ?? {}) as Json,
      });
      if (error) {
        console.warn("[outbound_email_log] insert:", error.message);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn("[outbound_email_log] insert failed:", message);
    }
  })();
}