const IOS12_RETURN_PATHS = new Set([
  "/ios12/home.html",
  "/ios12/mie.html",
  "/ios12/shop.html",
  "/ios12/rette.html",
  "/ios12/segreteria.html",
  "/ios12/segreteria-quote.html",
]);

/** Solo la versione Safari 12 può chiedere questi ritorni. Il sito attuale non li invia. */
export function ios12ReturnPath(value: unknown): string | null {
  const path = String(value || "").trim();
  return IOS12_RETURN_PATHS.has(path) ? path : null;
}
