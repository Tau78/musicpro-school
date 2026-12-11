import { NextResponse } from "next/server";

import {
  giftFiscalYear,
  giftMaxPacks,
  giftPackHours,
  giftPackPriceCents,
  GIFT_INSTRUMENTS,
  isGiftMusicCampaignEnabled,
} from "@/lib/regalo-musica/config";
import { quotaCentsForGiftYear } from "@/lib/regalo-musica/quota-amount";
import { giftCampaignScheduleMaxDate } from "@/lib/regalo-musica/rome-schedule";

export const runtime = "nodejs";

export async function GET() {
  if (!isGiftMusicCampaignEnabled()) {
    return NextResponse.json(
      { success: false, message: "Campagna non disponibile." },
      { status: 404 },
    );
  }

  const quotaCents = await quotaCentsForGiftYear();
  const packCents = giftPackPriceCents();

  return NextResponse.json({
    success: true,
    fiscalYear: giftFiscalYear(),
    quotaCents,
    packCents,
    packHours: giftPackHours(),
    maxPacks: giftMaxPacks(),
    instruments: GIFT_INSTRUMENTS.map((row) => ({
      slug: row.slug,
      label: row.label,
    })),
    scheduleMaxIso: giftCampaignScheduleMaxDate().toISOString(),
  });
}