import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./types/database";

type PushClient = SupabaseClient<Database>;

export type ExpoPushMessage = {
  title: string;
  body: string;
  data?: Record<string, string>;
};

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

function isExpoPushToken(token: string): boolean {
  return (
    token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken[")
  );
}

export async function upsertMemberExpoPushToken(
  client: PushClient,
  opts: {
    memberId: string;
    expoPushToken: string;
    platform?: string | null;
  },
): Promise<void> {
  const token = opts.expoPushToken.trim();
  if (!isExpoPushToken(token)) return;

  const { error } = await client.from("member_expo_push_tokens").upsert(
    {
      member_id: opts.memberId,
      expo_push_token: token,
      platform: opts.platform?.trim() || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "expo_push_token" },
  );
  if (error) {
    throw new Error(error.message || "Impossibile registrare il token push.");
  }
}

export async function listExpoPushTokensForMembers(
  client: PushClient,
  memberIds: string[],
): Promise<string[]> {
  const ids = [...new Set(memberIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return [];

  const { data, error } = await client
    .from("member_expo_push_tokens")
    .select("expo_push_token")
    .in("member_id", ids);
  if (error) {
    throw new Error(error.message || "Impossibile caricare i token push.");
  }

  return (data ?? [])
    .map((row) => row.expo_push_token)
    .filter((token) => isExpoPushToken(token));
}

/** Invia push Expo (no-op se nessun token o fetch fallisce). */
export async function sendExpoPushMessages(
  tokens: string[],
  message: ExpoPushMessage,
): Promise<void> {
  const unique = [...new Set(tokens.filter(isExpoPushToken))];
  if (unique.length === 0) return;

  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 100) {
    chunks.push(unique.slice(i, i + 100));
  }

  for (const batch of chunks) {
    const body = batch.map((to) => ({
      to,
      title: message.title,
      body: message.body,
      sound: "default" as const,
      data: message.data ?? {},
    }));

    try {
      await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    } catch {
      // best-effort; attendance save must not fail
    }
  }
}