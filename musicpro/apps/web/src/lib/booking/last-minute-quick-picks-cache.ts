import type { LastMinuteQuickPick } from "@/lib/booking/load-last-minute-quick-picks";

export type LastMinuteQuickPicksSnapshot = {
  memberId: string;
  fetchedAt: number;
  offers: LastMinuteQuickPick[];
  promoPriceEligible: boolean;
  overflowTonight: number;
  overflowUpcoming: number;
};

const STORAGE_KEY = "mp_lm_quick_picks_v1";
/** Mostra subito i chip; aggiorna in background entro questa finestra. */
export const LAST_MINUTE_QUICK_PICKS_CACHE_TTL_MS = 10 * 60 * 1000;

let memorySnapshot: LastMinuteQuickPicksSnapshot | null = null;

function stillBookable(offers: LastMinuteQuickPick[], now = Date.now()): LastMinuteQuickPick[] {
  return offers.filter((pick) => {
    const start = Date.parse(pick.startAt);
    return Number.isFinite(start) && start > now;
  });
}

function isFresh(snapshot: LastMinuteQuickPicksSnapshot, now: number): boolean {
  return now - snapshot.fetchedAt < LAST_MINUTE_QUICK_PICKS_CACHE_TTL_MS;
}

export function readLastMinuteQuickPicksCache(
  memberId: string,
): LastMinuteQuickPicksSnapshot | null {
  const now = Date.now();

  if (
    memorySnapshot?.memberId === memberId &&
    isFresh(memorySnapshot, now)
  ) {
    const offers = stillBookable(memorySnapshot.offers, now);
    if (offers.length === 0 && memorySnapshot.offers.length > 0) {
      return null;
    }
    return { ...memorySnapshot, offers };
  }

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastMinuteQuickPicksSnapshot;
    if (parsed.memberId !== memberId || !isFresh(parsed, now)) {
      return null;
    }
    const offers = stillBookable(parsed.offers, now);
    if (offers.length === 0 && parsed.offers.length > 0) {
      return null;
    }
    const snapshot = { ...parsed, offers };
    memorySnapshot = snapshot;
    return snapshot;
  } catch {
    return null;
  }
}

export function writeLastMinuteQuickPicksCache(
  snapshot: Omit<LastMinuteQuickPicksSnapshot, "fetchedAt"> & { fetchedAt?: number },
): void {
  const full: LastMinuteQuickPicksSnapshot = {
    ...snapshot,
    fetchedAt: snapshot.fetchedAt ?? Date.now(),
    offers: stillBookable(snapshot.offers),
  };
  memorySnapshot = full;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(full));
  } catch {
    // WKWebView / modalità privata
  }
}

export function clearLastMinuteQuickPicksCache(): void {
  memorySnapshot = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}