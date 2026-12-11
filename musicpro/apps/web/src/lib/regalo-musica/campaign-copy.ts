export type GiftCampaignCopy = {
  eyebrow: string;
  headline: string;
  metaTitle: string;
};

export function romeCalendarDate(now = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = formatter.formatToParts(now);
  const read = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: read("year"), month: read("month"), day: read("day") };
}

/** Dal 26 dicembre (Roma) fino a fine campagna (anche gennaio): copy post-Natale. */
export function isGiftCampaignPostChristmas(now = new Date()): boolean {
  const { month, day } = romeCalendarDate(now);
  if (month === 1) return true;
  return month === 12 && day >= 26;
}

export function getGiftCampaignCopy(now = new Date()): GiftCampaignCopy {
  if (isGiftCampaignPostChristmas(now)) {
    return {
      eyebrow: "Fai un regalo inaspettato",
      headline: "REGALA MUSICA!",
      metaTitle: "Regala musica | MusicPro School",
    };
  }
  const { year } = romeCalendarDate(now);
  return {
    eyebrow: `Natale ${year}`,
    headline: "A NATALE REGALA MUSICA!",
    metaTitle: "A Natale regala musica | MusicPro School",
  };
}