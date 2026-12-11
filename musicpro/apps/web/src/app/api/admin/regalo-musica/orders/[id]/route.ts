import { NextRequest, NextResponse } from "next/server";

import type { Database } from "@musicpro/database";

import { normalizeGiftDeliveryMode } from "@/lib/regalo-musica/delivery-mode";
import {
  fiscalCodesByReceiptIds,
  mapGiftOrderAdminRow,
} from "@/lib/regalo-musica/gift-order-admin-map";
import { requireGiftOrdersAdmin } from "@/lib/regalo-musica/require-gift-orders-admin";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function loadOrder(id: string, gate: Exclude<Awaited<ReturnType<typeof requireGiftOrdersAdmin>>, { ok: false }>) {
  const { data, error } = await gate.service
    .from("music_gift_orders")
    .select("*")
    .eq("id", id.trim())
    .maybeSingle();

  if (error) {
    return {
      response: NextResponse.json(
        { success: false, message: error.message },
        { status: 500 },
      ),
    };
  }
  if (!data) {
    return {
      response: NextResponse.json(
        { success: false, message: "Ordine non trovato." },
        { status: 404 },
      ),
    };
  }
  return { order: data };
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const gate = await requireGiftOrdersAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  const loaded = await loadOrder(id, gate);
  if ("response" in loaded) return loaded.response;

  const fiscalById = await fiscalCodesByReceiptIds(gate.service, [
    loaded.order.quota_fiscal_receipt_id,
    loaded.order.pack_fiscal_receipt_id,
  ]);

  return NextResponse.json({
    success: true,
    order: mapGiftOrderAdminRow(loaded.order, fiscalById),
  });
}

interface PatchBody {
  delivery_mode?: string;
  beneficiary_notify_scheduled_at?: string | null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const gate = await requireGiftOrdersAdmin();
  if (!gate.ok) return gate.response;

  const { id } = await context.params;
  let body: PatchBody;
  try {
    body = (await request.json()) as PatchBody;
  } catch {
    return NextResponse.json(
      { success: false, message: "Richiesta non valida." },
      { status: 400 },
    );
  }

  const loaded = await loadOrder(id, gate);
  if ("response" in loaded) return loaded.response;

  const update: Database["public"]["Tables"]["music_gift_orders"]["Update"] =
    {
      updated_at: new Date().toISOString(),
    };

  if (body.delivery_mode !== undefined) {
    const mode = normalizeGiftDeliveryMode(String(body.delivery_mode));
    if (!mode) {
      return NextResponse.json(
        { success: false, message: "Modalità consegna non valida." },
        { status: 400 },
      );
    }
    update.delivery_mode = mode;
  }

  if (body.beneficiary_notify_scheduled_at !== undefined) {
    const raw = body.beneficiary_notify_scheduled_at;
    if (raw === null || raw === "") {
      update.beneficiary_notify_scheduled_at = null;
    } else {
      const parsed = new Date(raw);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { success: false, message: "Data programmata non valida." },
          { status: 400 },
        );
      }
      update.beneficiary_notify_scheduled_at = parsed.toISOString();
    }
  }

  if (
    body.delivery_mode === undefined &&
    body.beneficiary_notify_scheduled_at === undefined
  ) {
    return NextResponse.json(
      { success: false, message: "Nessun campo da aggiornare." },
      { status: 400 },
    );
  }

  const { data, error } = await gate.service
    .from("music_gift_orders")
    .update(update)
    .eq("id", loaded.order.id)
    .select("*")
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { success: false, message: error?.message || "Aggiornamento fallito." },
      { status: 500 },
    );
  }

  const fiscalById = await fiscalCodesByReceiptIds(gate.service, [
    data.quota_fiscal_receipt_id,
    data.pack_fiscal_receipt_id,
  ]);

  return NextResponse.json({
    success: true,
    order: mapGiftOrderAdminRow(data, fiscalById),
  });
}