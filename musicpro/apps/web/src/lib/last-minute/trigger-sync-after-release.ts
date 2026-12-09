import { type Database } from "@musicpro/database";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { syncLastMinuteAfterBookingReleased } from "@/lib/last-minute/sync-last-minute-day";

function serviceClient(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Best-effort: campagne LM dinamiche + digest dopo annullamento in fascia serata. */
export function triggerLastMinuteSyncAfterBookingRelease(bookingId: string): void {
  const id = bookingId.trim();
  if (!id) return;

  const run = async () => {
    const service = serviceClient();
    if (!service) {
      console.warn("[lm-sync-release] Supabase service role assente");
      return;
    }
    try {
      const result = await syncLastMinuteAfterBookingReleased(service, id);
      if ("skipped" in result && result.skipped) {
        console.info("[lm-sync-release] skip", id.slice(0, 8), result.reason);
        return;
      }
      const stats = result as { phase1Created?: number };
      console.info(
        "[lm-sync-release] ok",
        id.slice(0, 8),
        `phase1+${stats.phase1Created ?? 0}`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn("[lm-sync-release]", message.slice(0, 300));
    }
  };

  void run();
}