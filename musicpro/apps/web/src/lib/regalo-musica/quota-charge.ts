/** Pure: importo quota da mettere in ordine (centesimi). */
export function giftQuotaChargeCents(
  catalogCents: number,
  alreadyPaid: boolean,
): number {
  if (!Number.isFinite(catalogCents) || catalogCents < 0) return 0;
  return alreadyPaid ? 0 : Math.round(catalogCents);
}
