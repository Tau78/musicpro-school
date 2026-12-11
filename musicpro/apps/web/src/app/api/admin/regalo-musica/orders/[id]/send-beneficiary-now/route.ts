import { NextRequest, NextResponse } from "next/server";

import { sendBeneficiaryScheduledGiftEmail } from "@/lib/regalo-musica/gift-beneficiary-scheduled";
import { requireGiftOrdersAdmin } from "@/lib/regalo-musica/require-gift-orders-admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: RouteContext) {
  const gate = await requireGiftOrdersAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  const { data: order, error } = await gate.service
    .from("music_gift_orders")
    .select("*")
    .eq("id", id.trim())
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500 },
    );
  }
  if (!order) {
    return NextResponse.json(
      { success: false, message: "Ordine non trovato." },
      { status: 404 },
    );
  }
  if (order.status !== "paid") {
    return NextResponse.json(
      { success: false, message: "Ordine non pagato." },
      { status: 400 },
    );
  }

  const result = await sendBeneficiaryScheduledGiftEmail(order, { force: true });
  if (!result.success) {
    return NextResponse.json(
      { success: false, message: result.message || "Invio fallito." },
      { status: 400 },
    );
  }

  return NextResponse.json({ success: true });
}