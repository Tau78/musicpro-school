import { NextResponse } from "next/server";

import {
  giftFiscalYear,
  giftMaxPacks,
  giftPackHours,
  giftPackPriceCents,
  GIFT_INSTRUMENTS,
  isGiftMusicCampaignEnabled,
} from "@/lib/regalo-musica/config";
import { resolveGiftQuotaCharge } from "@/lib/regalo-musica/quota-amount";
import { giftCampaignScheduleMaxDate } from "@/lib/regalo-musica/rome-schedule";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!isGiftMusicCampaignEnabled()) {
    return NextResponse.json(
      { success: false, message: "Campagna non disponibile." },
      { status: 404 },
    );
  }

  const url = new URL(request.url);
  const recipientEmail = url.searchParams.get("email")?.trim() || null;
  const quota = await resolveGiftQuotaCharge({ recipientEmail });
  const packCents = giftPackPriceCents();

  return NextResponse.json({
    success: true,
    fiscalYear: giftFiscalYear(),
    /** Importo quota da addebitare (0 se già versata per l'email). */
    quotaCents: quota.chargeCents,
    catalogQuotaCents: quota.catalogCents,
    quotaAlreadyPaid: quota.alreadyPaid,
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
