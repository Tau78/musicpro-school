import { wrapSchoolEmail } from "@/lib/email/school-email-layout";
import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

import {
  attachVoucherToBuyerAfterPayment,
  giftDeliveryModeLabel,
  giftDeliveryUsesSedeTemplate,
  normalizeGiftDeliveryMode,
  staffDeliverySummary,
  type GiftDeliveryMode,
} from "./delivery-mode";
import { sendBeneficiaryGiftEmailIfDue } from "./gift-beneficiary-scheduled";
import {
  fiscalAttachmentsForGiftOrder,
  issueMusicGiftFiscalReceipts,
} from "./gift-fiscal";
import type { MusicGiftOrderRow } from "./gift-order-service";
import { renderGiftVoucherJpeg } from "./gift-voucher-render";
import { formatScheduleDateItalian } from "./rome-schedule";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatEuroFromCents(cents: number): string {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

function segreteriaRecipients(): string[] {
  const raw =
    process.env.SEGRETERIA_EMAIL?.trim() ||
    process.env.BOOKING_STAFF_EMAIL?.trim() ||
    process.env.GOOGLE_SMTP_USER?.trim() ||
    "";
  if (!raw) return [];
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function detailTable(rows: Array<[string, string]>): string {
  const htmlRows = rows
    .map(
      ([label, value], index) =>
        `<tr><td style="padding:10px 14px;border-bottom:${index === rows.length - 1 ? "0" : "1px solid #eee"};color:#6b7280;width:160px;font-size:14px;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:10px 14px;border-bottom:${index === rows.length - 1 ? "0" : "1px solid #eee"};font-weight:600;font-size:15px;color:#111827;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin:8px 0 4px;background:#faf8f3;border-radius:10px;">${htmlRows}</table>`;
}

const SCHOOL_APP_URL = (
  process.env.SCHOOL_PUBLIC_URL?.trim() ||
  process.env.NEXT_PUBLIC_APP_URL?.trim() ||
  "https://school.musicproeventi.it"
).replace(/\/$/, "");

function resolveMode(order: MusicGiftOrderRow): GiftDeliveryMode {
  return normalizeGiftDeliveryMode(order.delivery_mode) ?? "buyer_print";
}

async function renderVoucherForOrder(order: MusicGiftOrderRow) {
  const mode = resolveMode(order);
  const voucherJpeg = await renderGiftVoucherJpeg({
    lessonCount: order.lesson_count,
    instrumentLine: order.instrument_label,
    personalMessage: order.personal_message ?? undefined,
    deliveryMode: mode,
    preview: false,
  });
  const voucherBase64 = voucherJpeg.toString("base64");
  const voucherFilename = giftDeliveryUsesSedeTemplate(mode)
    ? `buono-stampa-sede-${order.lesson_count}-lezioni.jpg`
    : `buono-regalo-${order.voucher_code}.jpg`;
  return { mode, voucherBase64, voucherFilename };
}

async function fetchPaidGiftOrder(
  orderId: string,
): Promise<{ order: MusicGiftOrderRow } | { error: string }> {
  const service = createServiceRoleClient();
  const { data: order, error } = await service
    .from("music_gift_orders")
    .select("*")
    .eq("id", orderId.trim())
    .maybeSingle();

  if (error || !order) {
    return { error: "Ordine regalo non trovato." };
  }
  if (order.status !== "paid") {
    return { error: "Ordine non ancora pagato." };
  }
  return { order };
}

export async function sendMusicGiftBuyerEmail(
  order: MusicGiftOrderRow,
): Promise<{ sent: boolean; error?: string }> {
  const mode = resolveMode(order);
  const { voucherBase64, voucherFilename } = await renderVoucherForOrder(order);
  const deliveryLine = staffDeliverySummary(mode);

  const buyerName = `${order.buyer_first_name} ${order.buyer_last_name}`.trim();
  const recipientName =
    `${order.recipient_first_name} ${order.recipient_last_name}`.trim();
  const adminUrl = `${SCHOOL_APP_URL}/admin/associati/${order.beneficiary_member_id}`;
  const totalLabel = formatEuroFromCents(order.total_centesimi);
  const quotaLabel = formatEuroFromCents(order.quota_centesimi);
  const packsLabel = formatEuroFromCents(order.packs_centesimi);
  const quotaIncluded = order.quota_centesimi > 0;
  const quotaBreakdown = quotaIncluded
    ? `quota ${order.fiscal_year} ${quotaLabel} + pacchetti ${packsLabel}`
    : `quota ${order.fiscal_year} già versata (non addebitata) + pacchetti ${packsLabel}`;
  const scheduleLabel = order.beneficiary_notify_scheduled_at
    ? formatScheduleDateItalian(order.beneficiary_notify_scheduled_at)
    : null;

  const buyerAttachHint = attachVoucherToBuyerAfterPayment(mode)
    ? "Trovi il buono in allegato: potrai inoltrarlo o stamparlo quando vuoi."
    : mode === "musicpro_print"
      ? "Prepara il buono in sede: la segreteria ha ricevuto i dettagli per la stampa sulla pergamena."
      : "Il buono verrà inviato al beneficiario alla data programmata.";

  const buyerText = [
    `Ciao ${order.buyer_first_name},`,
    "",
    "Grazie! Il pagamento del regalo musica è andato a buon fine.",
    "",
    `Codice ordine: ${order.voucher_code}`,
    `Totale: ${totalLabel} (${quotaBreakdown})`,
    "",
    deliveryLine,
    "",
    `Beneficiario: ${recipientName} — ${order.recipient_email}`,
    "",
    buyerAttachHint,
    "",
    scheduleLabel
      ? `Il ${scheduleLabel} invieremo a ${recipientName} l'email per completare l'iscrizione (e gli allegati previsti).`
      : "",
    "Il destinatario dovrà completare l'iscrizione associativa prima di usare le ore.",
    "",
    "MusicPro School",
  ]
    .filter(Boolean)
    .join("\n");

  const buyerHtmlBody = [
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a1a1a;">Grazie <strong>${escapeHtml(order.buyer_first_name)}</strong>! Il pagamento è andato a buon fine.</p>`,
    detailTable([
      ["Codice ordine", order.voucher_code],
      ["Totale", totalLabel],
      [
        "Quota anno",
        quotaIncluded
          ? `${order.fiscal_year} — ${quotaLabel}`
          : `${order.fiscal_year} — già versata (0,00 €)`,
      ],
      ["Pacchetti", `${order.pack_count} × 4 ore — ${packsLabel}`],
      ["Beneficiario", `${recipientName} — ${order.recipient_email}`],
      ["Consegna", giftDeliveryModeLabel(mode)],
      ...(scheduleLabel
        ? ([["Email al destinatario", scheduleLabel]] as Array<[string, string]>)
        : []),
    ]),
    `<p style="margin:14px 0 0;font-size:14px;line-height:1.45;color:#4b5563;">Il destinatario dovrà completare l'iscrizione prima di usare le ore in scuola.</p>`,
  ].join("");

  const buyerHtml = wrapSchoolEmail({
    appOrigin: SCHOOL_APP_URL,
    preheader: `Regalo musica confermato — ${order.voucher_code}`,
    kicker: "Regalo musica",
    title: "Pagamento ricevuto",
    htmlBody: buyerHtmlBody,
    showAppDownload: false,
    lockupLine: "NATALE",
  });

  const fiscalAttachments = await fiscalAttachmentsForGiftOrder(order);
  const voucherAttachments = attachVoucherToBuyerAfterPayment(mode)
    ? [
        {
          filename: voucherFilename,
          content: voucherBase64,
          content_type: "image/jpeg",
        },
      ]
    : [];

  const buyerMail = await sendEnrollmentEmail({
    to: [order.buyer_email],
    subject: `Regalo musica confermato — ${order.voucher_code}`,
    text: buyerText,
    html: buyerHtml,
    emailLog: {
      kind: "gift_buyer",
      metadata: { music_gift_order_id: order.id },
    },
    attachments:
      voucherAttachments.length > 0 || fiscalAttachments.length > 0
        ? [...voucherAttachments, ...fiscalAttachments]
        : undefined,
  });

  return {
    sent: buyerMail.sent,
    error: buyerMail.error,
  };
}

export async function sendMusicGiftStaffEmail(
  order: MusicGiftOrderRow,
): Promise<{ sent: boolean; error?: string; skipped?: boolean }> {
  const segreteriaTo = segreteriaRecipients();
  if (segreteriaTo.length === 0) {
    return { sent: false, skipped: true, error: "Nessun indirizzo segreteria." };
  }

  const mode = resolveMode(order);
  const { voucherBase64, voucherFilename } = await renderVoucherForOrder(order);
  const deliveryLine = staffDeliverySummary(mode);
  const buyerName = `${order.buyer_first_name} ${order.buyer_last_name}`.trim();
  const recipientName =
    `${order.recipient_first_name} ${order.recipient_last_name}`.trim();
  const adminUrl = `${SCHOOL_APP_URL}/admin/associati/${order.beneficiary_member_id}`;
  const scheduleLabel = order.beneficiary_notify_scheduled_at
    ? formatScheduleDateItalian(order.beneficiary_notify_scheduled_at)
    : null;

  const segText = [
    "Nuovo regalo musica pagato online.",
    deliveryLine,
    `Acquirente: ${buyerName} — ${order.buyer_email} — ${order.buyer_phone}`,
    `Beneficiario: ${recipientName} — ${order.recipient_email} — ${order.recipient_phone}`,
    `Sul buono: ${order.lesson_count} LEZIONI — ${order.instrument_label}`,
    `Pacchetti in sospeso (wallet): ${order.pending_pack_count}`,
    `Codice: ${order.voucher_code}`,
    scheduleLabel ? `Email beneficiario programmata: ${scheduleLabel}` : "",
    `Scheda beneficiario: ${adminUrl}`,
    order.personal_message ? `Messaggio: ${order.personal_message}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const segHtmlBody = [
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.5;color:#1a1a1a;">Nuovo regalo musica pagato online.</p>`,
    `<p style="margin:0 0 14px;font-size:16px;font-weight:700;color:#9d0400;">${escapeHtml(deliveryLine)}</p>`,
    detailTable([
      ["Acquirente", `${buyerName} — ${order.buyer_email} — ${order.buyer_phone}`],
      [
        "Beneficiario",
        `${recipientName} — ${order.recipient_email} — ${order.recipient_phone}`,
      ],
      ["Sul buono", `${order.lesson_count} LEZIONI — ${order.instrument_label}`],
      [
        "Quota anno",
        order.quota_centesimi > 0
          ? `${order.fiscal_year} — ${formatEuroFromCents(order.quota_centesimi)}`
          : `${order.fiscal_year} — già versata (non addebitata)`,
      ],
      ["Codice ordine", order.voucher_code],
      ["Messaggio", order.personal_message?.trim() || "—"],
    ]),
    `<p style="margin:14px 0 0;font-size:14px;color:#4b5563;">In allegato il file per ${giftDeliveryUsesSedeTemplate(mode) ? "stampa in sede" : "archivio segreteria"}.</p>`,
  ].join("");

  const segHtml = wrapSchoolEmail({
    appOrigin: SCHOOL_APP_URL,
    preheader: `${order.voucher_code} · ${buyerName}`,
    kicker: "Segreteria",
    title: "Regalo musica",
    htmlBody: segHtmlBody,
    ctas: [{ href: adminUrl, label: "Scheda beneficiario" }],
    showAppDownload: false,
    lockupLine: "REGALO",
  });

  const staffMail = await sendEnrollmentEmail({
    to: segreteriaTo,
    subject: `Regalo musica — ${order.voucher_code} — ${giftDeliveryUsesSedeTemplate(mode) ? "STAMPA IN SEDE" : "Dettaglio ordine"}`,
    text: segText,
    html: segHtml,
    emailLog: {
      kind: "gift_staff",
      metadata: { music_gift_order_id: order.id },
    },
    attachments: [
      {
        filename: voucherFilename,
        content: voucherBase64,
        content_type: "image/jpeg",
      },
    ],
  });

  return {
    sent: staffMail.sent,
    error: staffMail.error,
  };
}

export async function completeMusicGiftOrderEmails(
  orderId: string,
): Promise<{ success: boolean; message?: string }> {
  const service = createServiceRoleClient();
  const { data: order, error } = await service
    .from("music_gift_orders")
    .select("*")
    .eq("id", orderId.trim())
    .maybeSingle();

  if (error || !order) {
    return { success: false, message: "Ordine regalo non trovato." };
  }
  if (order.status !== "paid") {
    return { success: false, message: "Ordine non ancora pagato." };
  }
  if (order.emails_sent_at) {
    return { success: true };
  }

  const fiscal = await issueMusicGiftFiscalReceipts(order);
  if (!fiscal.success) {
    return { success: false, message: fiscal.message };
  }

  const { data: orderFresh } = await service
    .from("music_gift_orders")
    .select("*")
    .eq("id", order.id)
    .maybeSingle();

  const buyerMail = await sendMusicGiftBuyerEmail(orderFresh ?? order);
  const staffMail = await sendMusicGiftStaffEmail(order);

  if (!buyerMail.sent) {
    return {
      success: false,
      message: buyerMail.error || "Invio email acquirente fallito.",
    };
  }

  const sentAt = new Date().toISOString();
  await service
    .from("music_gift_orders")
    .update({
      emails_sent_at: sentAt,
      buyer_email_sent_at: sentAt,
      staff_email_sent_at:
        staffMail.sent && !staffMail.skipped
          ? sentAt
          : order.staff_email_sent_at,
      updated_at: sentAt,
    })
    .eq("id", order.id);

  const { data: orderAfterEmails } = await service
    .from("music_gift_orders")
    .select("*")
    .eq("id", order.id)
    .maybeSingle();
  if (orderAfterEmails) {
    await sendBeneficiaryGiftEmailIfDue(orderAfterEmails);
  }

  return { success: true };
}

export async function resendMusicGiftBuyerEmail(
  orderId: string,
): Promise<{ success: boolean; message?: string }> {
  const loaded = await fetchPaidGiftOrder(orderId);
  if ("error" in loaded) {
    return { success: false, message: loaded.error };
  }

  const result = await sendMusicGiftBuyerEmail(loaded.order);
  if (!result.sent) {
    return {
      success: false,
      message: result.error || "Invio email acquirente fallito.",
    };
  }

  const sentAt = new Date().toISOString();
  await createServiceRoleClient()
    .from("music_gift_orders")
    .update({
      buyer_email_sent_at: sentAt,
      updated_at: sentAt,
    })
    .eq("id", loaded.order.id);

  return { success: true };
}

export async function resendMusicGiftStaffEmail(
  orderId: string,
): Promise<{ success: boolean; message?: string }> {
  const loaded = await fetchPaidGiftOrder(orderId);
  if ("error" in loaded) {
    return { success: false, message: loaded.error };
  }

  const result = await sendMusicGiftStaffEmail(loaded.order);
  if (result.skipped) {
    return {
      success: false,
      message: result.error || "Segreteria non configurata.",
    };
  }
  if (!result.sent) {
    return {
      success: false,
      message: result.error || "Invio email segreteria fallito.",
    };
  }

  const sentAt = new Date().toISOString();
  await createServiceRoleClient()
    .from("music_gift_orders")
    .update({
      staff_email_sent_at: sentAt,
      updated_at: sentAt,
    })
    .eq("id", loaded.order.id);

  return { success: true };
}