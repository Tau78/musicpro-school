export type PrenotazioniLista =
  | "da-approvare"
  | "prossime"
  | "passate"
  | "cestino";

export function parsePrenotazioniLista(
  value: string | undefined | null,
): PrenotazioniLista {
  // Compat bookmark/redirect: lista=tutte → Passate
  if (value === "tutte" || value === "passate") return "passate";
  if (value === "prossime" || value === "cestino") return value;
  return "da-approvare";
}
