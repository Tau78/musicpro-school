import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./types/database";

type NotifyClient = SupabaseClient<Database>;

/** Edge function (service role): push ultima lezione dopo consumo presenza. */
export async function invokeLastLessonPackPush(
  client: NotifyClient,
  input: { lessonId: string; consumedMemberIds: string[] },
): Promise<void> {
  const lessonId = input.lessonId.trim();
  const consumedMemberIds = input.consumedMemberIds
    .map((id) => id.trim())
    .filter(Boolean);
  if (!lessonId || consumedMemberIds.length === 0) return;

  try {
    await client.functions.invoke("lesson-pack-last-push", {
      body: { lessonId, consumedMemberIds },
    });
  } catch {
    // best-effort
  }
}