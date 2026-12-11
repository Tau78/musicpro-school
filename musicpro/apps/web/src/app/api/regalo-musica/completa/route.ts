import { NextResponse } from "next/server";

import { gateCompletaInvioIscrizione } from "@/lib/iscrizione/internal-auth";
import { completeMusicGiftOrderEmails } from "@/lib/regalo-musica/gift-email";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const gate = gateCompletaInvioIscrizione(request);
  if (!gate.ok) {
    return NextResponse.json(
      { success: false, message: gate.message },
      { status: gate.status },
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

  const orderId = String((body as { orderId?: string }).orderId ?? "").trim();
  if (!orderId) {
    return NextResponse.json(
      { success: false, message: "ID ordine mancante." },
      { status: 400 },
    );
  }

  const result = await completeMusicGiftOrderEmails(orderId);
  if (!result.success) {
    return NextResponse.json(
      { success: false, message: result.message || "Invio email fallito." },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true });
}