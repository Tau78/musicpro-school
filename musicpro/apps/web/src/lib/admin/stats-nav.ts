export const STATS_PATH_PREFIX = "/admin/stats";

export const STATS_SUBSECTION_HREFS = {
  panoramica: "/admin/stats",
  utilizzo: "/admin/stats/utilizzo",
} as const;

/** Operativo sale (Promo, calendario sale dedicato) — raggiungibile anche da Stats mobile. */
export const SALE_PRENOTAZIONI_HREFS = {
  calendario: "/admin/prenotazioni/calendario",
  promo: "/admin/prenotazioni/last-minute",
} as const;

export function isSalePrenotazioniAdminPath(pathname: string): boolean {
  return (
    pathname === SALE_PRENOTAZIONI_HREFS.promo ||
    pathname.startsWith(`${SALE_PRENOTAZIONI_HREFS.promo}/`) ||
    pathname === SALE_PRENOTAZIONI_HREFS.calendario ||
    pathname.startsWith(`${SALE_PRENOTAZIONI_HREFS.calendario}/`) ||
    pathname.startsWith(`${SALE_PRENOTAZIONI_HREFS.calendario}?`)
  );
}

export function isStatsPath(pathname: string): boolean {
  return (
    pathname === STATS_PATH_PREFIX ||
    pathname.startsWith(`${STATS_PATH_PREFIX}/`) ||
    isSalePrenotazioniAdminPath(pathname)
  );
}
