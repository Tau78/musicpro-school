export const GIFT_INSTRUMENTS = [
  { slug: "canto", label: "Canto", voucherLine: "DI CANTO" },
  { slug: "batteria", label: "Batteria", voucherLine: "DI BATTERIA" },
  { slug: "basso", label: "Basso", voucherLine: "DI BASSO" },
  { slug: "chitarra", label: "Chitarra", voucherLine: "DI CHITARRA" },
  { slug: "piano", label: "Piano e tastiere", voucherLine: "DI PIANOFORTE" },
  {
    slug: "propedeutica",
    label: "Propedeutica",
    voucherLine: "DI PROPEDEUTICA MUSICALE",
  },
] as const;

export type GiftInstrumentSlug = (typeof GIFT_INSTRUMENTS)[number]["slug"];

export function giftFiscalYear(): number {
  const raw = process.env.GIFT_MUSIC_FISCAL_YEAR?.trim();
  const parsed = raw ? Number.parseInt(raw, 10) : 2027;
  return Number.isFinite(parsed) ? parsed : 2027;
}

export function giftPackPriceCents(): number {
  const eur = Number(process.env.GIFT_MUSIC_PACK_PRICE_EUR ?? "120");
  return Math.round((Number.isFinite(eur) ? eur : 120) * 100);
}

export function giftPackHours(): number {
  const h = Number(process.env.GIFT_MUSIC_PACK_HOURS ?? "4");
  return Number.isFinite(h) ? h : 4;
}

export function giftMaxPacks(): number {
  const n = Number(process.env.GIFT_MUSIC_MAX_PACKS ?? "10");
  return Number.isFinite(n) ? Math.min(10, Math.max(1, n)) : 10;
}

export function isGiftMusicCampaignEnabled(): boolean {
  const flag = process.env.GIFT_MUSIC_CAMPAIGN_ENABLED?.trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "off") return false;
  return true;
}

export function instrumentBySlug(slug: string) {
  return GIFT_INSTRUMENTS.find((row) => row.slug === slug) ?? null;
}