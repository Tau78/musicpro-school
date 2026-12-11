import { NextResponse } from "next/server";

import {
  fiscalCodesByReceiptIds,
  mapGiftOrderAdminRow,
} from "@/lib/regalo-musica/gift-order-admin-map";
import { requireGiftOrdersAdmin } from "@/lib/regalo-musica/require-gift-orders-admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireGiftOrdersAdmin();
  if (!gate.ok) return gate.response;

  try {
    const { data: rows, error } = await gate.service
      .from("music_gift_orders")
      .select("*")
      .eq("status", "paid")
      .order("paid_at", { ascending: false, nullsFirst: false })
      .limit(100);

    if (error) {
      return NextResponse.json(
        { success: false, message: error.message },
        { status: 500 },
      );
    }

    const receiptIds = (rows ?? []).flatMap((row) => [
      row.quota_fiscal_receipt_id,
      row.pack_fiscal_receipt_id,
    ]);
    const fiscalById = await fiscalCodesByReceiptIds(gate.service, receiptIds);

    const orders = (rows ?? []).map((row) =>
      mapGiftOrderAdminRow(row, fiscalById),
    );

    return NextResponse.json({ success: true, orders });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}