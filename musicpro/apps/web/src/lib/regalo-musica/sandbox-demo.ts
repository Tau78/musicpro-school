/**
 * Account demo / sandbox per campagne pubbliche guest (es. regala-musica).
 * Nessun pagamento Nexi reale: checkout completa l'ordine via RPC.
 */

/** Canonical demo buyer (members.is_test_account + setup-test-associato-mauro). */
export const GIFT_MUSIC_DEMO_BUYER_EMAIL = "mauro.andreoni@gmail.com";

function parseAllowlist(): string[] {
  const fromEnv =
    process.env.GIFT_MUSIC_SANDBOX_BUYER_EMAILS?.trim() ||
    process.env.GIFT_MUSIC_DEMO_BUYER_EMAILS?.trim() ||
    "";
  const extras = fromEnv
    .split(/[,;]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [GIFT_MUSIC_DEMO_BUYER_EMAIL, ...extras];
}

export function normalizeGiftEmail(email: string): string {
  return String(email ?? "")
    .trim()
    .toLowerCase();
}

/** True se l'email acquirente è l'account demo (o allowlist env). */
export function isGiftMusicSandboxBuyerEmail(email: string): boolean {
  const normalized = normalizeGiftEmail(email);
  if (!normalized) return false;
  return parseAllowlist().includes(normalized);
}
