import { NextResponse } from "next/server";

import { isGiftMusicCampaignEnabled } from "@/lib/regalo-musica/config";
import { createMusicGiftCheckout } from "@/lib/regalo-musica/gift-order-service";
import { validateGiftWizardPayload } from "@/lib/regalo-musica/validators";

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

  const validated = validateGiftWizardPayload(body);
  if (!validated.ok) {
    return NextResponse.json(
      { success: false, message: validated.message },
      { status: 400 },
    );
  }

  const result = await createMusicGiftCheckout(validated.data);
  if (!result.success) {
    return NextResponse.json(
      { success: false, message: result.message },
      { status: 400 },
    );
  }

  return NextResponse.json({
    success: true,
    paymentUrl: result.paymentUrl,
    orderId: result.orderId,
    voucherCode: result.voucherCode,
  });
}