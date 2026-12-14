import { wrapSchoolEmail } from "@/lib/email/school-email-layout";
import { createIscrizioneMagicLink } from "@/lib/iscrizione/enrollment-service";
import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

import {
  attachVoucherToBeneficiaryScheduled,
  normalizeGiftDeliveryMode,
} from "./delivery-mode";
import type { MusicGiftOrderRow } from "./gift-order-service";
import { formatScheduleDateItalian } from "./rome-schedule";
import { renderGiftVoucherJpeg } from "./gift-voucher-render";

const SCHOOL_APP_URL = (
  process.env.SCHOOL_PUBLIC_URL?.trim() ||
  process.env.NEXT_PUBLIC_APP_URL?.trim() ||
  "https://school.musicproeventi.it"
).replace(/\/$/, "");

export async function sendBeneficiaryScheduledGiftEmail(
  order: MusicGiftOrderRow,
  options?: { force?: boolean },
): Promise<{ success: boolean; message?: string }> {
  if (!order.beneficiary_notify_scheduled_at && !options?.force) {
    return { success: false, message: "Data programmata mancante." };
  }
  if (order.beneficiary_notify_sent_at && !options?.force) {
    return { success: true };
  }

  const recipientName =
    `${order.recipient_first_name} ${order.recipient_last_name}`.trim();
  const buyerName =
    `${order.buyer_first_name} ${order.buyer_last_name}`.trim();
  const scheduleLabel = order.beneficiary_notify_scheduled_at
    ? formatScheduleDateItalian(order.beneficiary_notify_scheduled_at)
    : options?.force
      ? "ora"
      : "";

  const deliveryMode =
    normalizeGiftDeliveryMode(order.delivery_mode) ?? "buyer_print";
  const attachVoucher = attachVoucherToBeneficiaryScheduled(deliveryMode);
  let attachments:
    | Array<{ filename: string; content: string; content_type?: string }>
    | undefined;

  if (attachVoucher) {
    const jpeg = await renderGiftVoucherJpeg({
      lessonCount: order.lesson_count,
      instrumentLine: order.instrument_label,
      personalMessage: order.personal_message ?? undefined,
      deliveryMode,
      preview: false,
    });
    attachments = [
      {
        filename: `buono-regalo-${order.voucher_code}.jpg`,
        content: jpeg.toString("base64"),
        content_type: "image/jpeg",
      },
    ];
  }

  const service = createServiceRoleClient();
  const iscrizioneUrl = await createIscrizioneMagicLink(
    service,
    order.recipient_email,
    undefined,
    order.beneficiary_member_id,
  );

  const text = [
    `Ciao ${order.recipient_first_name},`,
    "",
    `${buyerName} ti ha regalato ore di musica in MusicPro School!`,
    "",
    `Il buono: ${order.lesson_count} lezioni — ${order.instrument_label}.`,
    order.personal_message ? `Messaggio: ${order.personal_message}` : "",
    "",
    "Per usare il regalo completa l'iscrizione associativa:",
    iscrizioneUrl,
    "",
    attachVoucher
      ? "Trovi il buono in allegato."
      : "Il buono ti verrà consegnato di persona da chi ti ha fatto il regalo.",
    "",
    "MusicPro School",
  ]
    .filter(Boolean)
    .join("\n");

  const htmlBody = [
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a1a1a;">Ciao <strong>${order.recipient_first_name}</strong>,</p>`,
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a1a1a;"><strong>${buyerName}</strong> ti ha regalato ore di musica in MusicPro School.</p>`,
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a1a1a;">Sul buono: <strong>${order.lesson_count} lezioni</strong> — ${order.instrument_label}.</p>`,
    order.personal_message
      ? `<p style="margin:0 0 14px;font-size:15px;font-style:italic;color:#4b5563;">«${order.personal_message}»</p>`
      : "",
    `<p style="margin:0 0 14px;font-size:14px;color:#4b5563;">Per attivare il regalo completa l'iscrizione. Programmato per: ${scheduleLabel}.</p>`,
  ].join("");

  const html = wrapSchoolEmail({
    appOrigin: SCHOOL_APP_URL,
    preheader: `Regalo musica da ${buyerName}`,
    kicker: "Regalo musica",
    title: recipientName,
    htmlBody,
    ctas: [{ href: iscrizioneUrl, label: "Completa l'iscrizione" }],
    showAppDownload: false,
    lockupLine: "REGALO",
  });

  const mail = await sendEnrollmentEmail({
    to: [order.recipient_email],
    subject: `${buyerName} ti ha regalato musica — MusicPro School`,
    text,
    html,
    attachments,
    emailLog: {
      kind: "gift_beneficiary",
      metadata: { music_gift_order_id: order.id },
    },
  });

  if (!mail.sent) {
    await service
      .from("music_gift_orders")
      .update({
        beneficiary_notify_error: mail.error ?? "Invio fallito",
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id);
    return { success: false, message: mail.error || "Invio fallito." };
  }

  await service
    .from("music_gift_orders")
    .update({
      beneficiary_notify_sent_at: new Date().toISOString(),
      beneficiary_notify_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  return { success: true };
}

/** Se la data programmata è già passata, invia subito (non aspettare il cron). */
export async function sendBeneficiaryGiftEmailIfDue(
  order: MusicGiftOrderRow,
): Promise<void> {
  if (!order.beneficiary_notify_scheduled_at) return;
  if (order.beneficiary_notify_sent_at) return;
  const dueMs = new Date(order.beneficiary_notify_scheduled_at).getTime();
  if (Number.isNaN(dueMs) || dueMs > Date.now()) return;
  await sendBeneficiaryScheduledGiftEmail(order);
}

export async function processDueBeneficiaryGiftEmails(): Promise<{
  processed: number;
  errors: string[];
}> {
  const service = createServiceRoleClient();
  const now = new Date().toISOString();
  const { data: rows, error } = await service
    .from("music_gift_orders")
    .select("*")
    .eq("status", "paid")
    .is("beneficiary_notify_sent_at", null)
    .not("beneficiary_notify_scheduled_at", "is", null)
    .lte("beneficiary_notify_scheduled_at", now)
    .limit(20);

  if (error) {
    return { processed: 0, errors: [error.message] };
  }

  const errors: string[] = [];
  let processed = 0;
  for (const row of rows ?? []) {
    const result = await sendBeneficiaryScheduledGiftEmail(row);
    if (result.success) processed += 1;
    else if (result.message) errors.push(`${row.voucher_code}: ${result.message}`);
  }
  return { processed, errors };
}