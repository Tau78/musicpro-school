import { NextRequest, NextResponse } from "next/server";

import { resendMusicGiftStaffEmail } from "@/lib/regalo-musica/gift-email";
import { requireGiftOrdersAdmin } from "@/lib/regalo-musica/require-gift-orders-admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, context: RouteContext) {
  const gate = await requireGiftOrdersAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  const result = await resendMusicGiftStaffEmail(id);
  if (!result.success) {
    return NextResponse.json(
      { success: false, message: result.message || "Invio fallito." },
      { status: 400 },
    );
  }

  return NextResponse.json({ success: true });
}