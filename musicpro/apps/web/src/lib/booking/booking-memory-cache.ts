import type { BookingMemoryRoomHint } from "@musicpro/database";

export type BookingMemorySnapshot = {
  memberId: string;
  fetchedAt: number;
  rooms: BookingMemoryRoomHint[];
};

const STORAGE_KEY = "mp_booking_memory_v1";
export const BOOKING_MEMORY_CACHE_TTL_MS = 10 * 60 * 1000;

let memorySnapshot: BookingMemorySnapshot | null = null;

function isFresh(snapshot: BookingMemorySnapshot, now: number): boolean {
  return now - snapshot.fetchedAt < BOOKING_MEMORY_CACHE_TTL_MS;
}

export function readBookingMemoryCache(
  memberId: string,
): BookingMemorySnapshot | null {
  const now = Date.now();

  if (
    memorySnapshot?.memberId === memberId &&
    isFresh(memorySnapshot, now)
  ) {
    return memorySnapshot;
  }

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookingMemorySnapshot;
    if (parsed.memberId !== memberId || !isFresh(parsed, now)) {
      return null;
    }
    memorySnapshot = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function writeBookingMemoryCache(
  snapshot: Omit<BookingMemorySnapshot, "fetchedAt"> & { fetchedAt?: number },
): void {
  const full: BookingMemorySnapshot = {
    ...snapshot,
    fetchedAt: snapshot.fetchedAt ?? Date.now(),
  };
  memorySnapshot = full;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(full));
  } catch {
    // WKWebView / modalità privata
  }
}

export function clearBookingMemoryCache(): void {
  memorySnapshot = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}