import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { parseSmtpErrorCode } from "@musicpro/database";

function eventiServiceClient(): SupabaseClient | null {
  const url = (process.env.EVENTI_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const key = (process.env.EVENTI_SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function workspaceMailboxGovernorEnabled(): boolean {
  return Boolean(eventiServiceClient());
}

export async function assertWorkspaceSmtpSendAllowed(
  recipientCount: number,
): Promise<{ allowed: true } | { allowed: false; reason: string }> {
  const client = eventiServiceClient();
  if (!client) return { allowed: true };

  const { data, error } = await client.rpc(
    "service_assert_workspace_smtp_send_allowed",
    {
      p_recipient_count: recipientCount,
      p_lane: "school",
    },
  );

  if (error) {
    // Migration Eventi non ancora in prod → non bloccare School.
    if (/does not exist|PGRST202/i.test(error.message)) {
      return { allowed: true };
    }
    console.warn("[workspace-governor] assert:", error.message);
    return { allowed: true };
  }

  const payload = data as { allowed?: boolean; reason?: string } | null;
  if (payload?.allowed === false) {
    return {
      allowed: false,
      reason: payload.reason ?? "mailbox_full",
    };
  }
  return { allowed: true };
}

export async function reportWorkspaceSmtpSend(params: {
  kind: string;
  recipientCount: number;
  status: "sent" | "failed";
  errorSnippet?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const client = eventiServiceClient();
  if (!client) return;

  const { error } = await client.rpc("service_report_workspace_smtp_sends", {
    p_source: "school",
    p_kind: params.kind,
    p_recipient_count: params.recipientCount,
    p_status: params.status,
    p_error_snippet: params.errorSnippet?.slice(0, 400) ?? null,
    p_metadata: params.metadata ?? {},
  });

  if (error && !/does not exist|PGRST202/i.test(error.message)) {
    console.warn("[workspace-governor] report:", error.message);
  }
}

export async function workspaceMailboxOnHardStop(errorText: string): Promise<void> {
  const client = eventiServiceClient();
  if (!client) return;
  if (!parseSmtpErrorCode(errorText)?.startsWith("550")) return;

  const { error } = await client.rpc("service_workspace_mailbox_on_hard_stop", {
    p_error: errorText.slice(0, 400),
  });
  if (error && !/does not exist|PGRST202/i.test(error.message)) {
    console.warn("[workspace-governor] hard_stop:", error.message);
  }
}