import type { MusicGiftOrderRow } from "./gift-order-service";
import {
  giftDeliveryModeLabel,
  normalizeGiftDeliveryMode,
  type GiftDeliveryMode,
} from "./delivery-mode";

export type GiftOrderAdminDto = {
  id: string;
  voucher_code: string;
  paid_at: string | null;
  buyer_name: string;
  buyer_email: string;
  recipient_name: string;
  recipient_email: string;
  delivery_mode: GiftDeliveryMode;
  delivery_mode_label: string;
  beneficiary_notify_scheduled_at: string | null;
  beneficiary_notify_sent_at: string | null;
  buyer_email_sent_at: string | null;
  staff_email_sent_at: string | null;
  beneficiary_notify_error: string | null;
  quota_fiscal_code: string | null;
  pack_fiscal_code: string | null;
  beneficiary_member_id: string;
};

export function deliveryModeForRow(
  raw: string,
): GiftDeliveryMode {
  return (
    normalizeGiftDeliveryMode(raw) ?? "buyer_print"
  );
}

export function mapGiftOrderAdminRow(
  order: MusicGiftOrderRow,
  fiscalById: Map<string, string>,
): GiftOrderAdminDto {
  const mode = deliveryModeForRow(order.delivery_mode);
  return {
    id: order.id,
    voucher_code: order.voucher_code,
    paid_at: order.paid_at,
    buyer_name: `${order.buyer_first_name} ${order.buyer_last_name}`.trim(),
    buyer_email: order.buyer_email,
    recipient_name:
      `${order.recipient_first_name} ${order.recipient_last_name}`.trim(),
    recipient_email: order.recipient_email,
    delivery_mode: mode,
    delivery_mode_label: giftDeliveryModeLabel(mode),
    beneficiary_notify_scheduled_at: order.beneficiary_notify_scheduled_at,
    beneficiary_notify_sent_at: order.beneficiary_notify_sent_at,
    buyer_email_sent_at: order.buyer_email_sent_at,
    staff_email_sent_at: order.staff_email_sent_at,
    beneficiary_notify_error: order.beneficiary_notify_error,
    quota_fiscal_code: order.quota_fiscal_receipt_id
      ? (fiscalById.get(order.quota_fiscal_receipt_id) ?? null)
      : null,
    pack_fiscal_code: order.pack_fiscal_receipt_id
      ? (fiscalById.get(order.pack_fiscal_receipt_id) ?? null)
      : null,
    beneficiary_member_id: order.beneficiary_member_id,
  };
}

export async function fiscalCodesByReceiptIds(
  service: ReturnType<typeof import("@/lib/supabase/service-role").createServiceRoleClient>,
  ids: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const { data } = await service
    .from("fiscal_receipts")
    .select("id, code")
    .in("id", unique);
  for (const row of data ?? []) {
    map.set(row.id, row.code);
  }
  return map;
}