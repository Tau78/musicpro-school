import { NextResponse } from "next/server";

import {
  giftPackHours,
  instrumentBySlug,
  isGiftMusicCampaignEnabled,
} from "@/lib/regalo-musica/config";
import { normalizeGiftDeliveryMode } from "@/lib/regalo-musica/delivery-mode";
import { renderGiftVoucherJpeg } from "@/lib/regalo-musica/gift-voucher-render";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isGiftMusicCampaignEnabled()) {
    return NextResponse.json(
      { success: false, message: "Campagna non disponibile." },
      { status: 404 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Richiesta non valida." },
      { status: 400 },
    );
  }

  const raw = body as Record<string, unknown>;
  const packCount = Number(raw.packCount);
  const instrumentSlug = String(raw.instrumentSlug ?? "").trim();
  const personalMessage = String(raw.personalMessage ?? "").trim();
  const deliveryMode =
    normalizeGiftDeliveryMode(String(raw.deliveryMode ?? "")) ?? "buyer_print";

  if (!Number.isInteger(packCount) || packCount < 1 || packCount > 10) {
    return NextResponse.json(
      { success: false, message: "Numero pacchetti non valido." },
      { status: 400 },
    );
  }

  const instrument = instrumentBySlug(instrumentSlug);
  if (!instrument) {
    return NextResponse.json(
      { success: false, message: "Strumento non valido." },
      { status: 400 },
    );
  }

  try {
    const jpeg = await renderGiftVoucherJpeg({
      lessonCount: packCount * giftPackHours(),
      instrumentLine: instrument.voucherLine,
      personalMessage: personalMessage || undefined,
      deliveryMode,
      preview: true,
    });

    return NextResponse.json({
      success: true,
      imageBase64: jpeg.toString("base64"),
      contentType: "image/jpeg",
    });
  } catch (err) {
    console.error("[regalo-musica/preview]", err);
    return NextResponse.json(
      {
        success: false,
        message: "Anteprima non disponibile al momento.",
      },
      { status: 500 },
    );
  }
}
