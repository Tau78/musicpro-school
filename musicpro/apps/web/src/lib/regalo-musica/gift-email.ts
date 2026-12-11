import { wrapSchoolEmail } from "@/lib/email/school-email-layout";
import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

import type { MusicGiftOrderRow } from "./gift-order-service";
import { renderGiftVoucherJpeg } from "./gift-voucher-render";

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

  const buyerName = `${order.buyer_first_name} ${order.buyer_last_name}`.trim();
  const recipientName =
    `${order.recipient_first_name} ${order.recipient_last_name}`.trim();
  const deliveryLine =
    order.delivery_mode === "pickup"
      ? "Consegna: STAMPA IN SEDE — stampare su pergamena e consegnare all'acquirente"
      : "Consegna: INVIO VIA EMAIL all'acquirente (non al beneficiario)";

  const voucherJpeg = await renderGiftVoucherJpeg({
    lessonCount: order.lesson_count,
    instrumentLine: order.instrument_label,
    personalMessage: order.personal_message ?? undefined,
    deliveryMode: order.delivery_mode,
    preview: false,
  });

  const voucherBase64 = voucherJpeg.toString("base64");
  const voucherFilename =
    order.delivery_mode === "pickup"
      ? `buono-stampa-sede-${order.lesson_count}-lezioni.jpg`
      : `buono-regalo-${order.voucher_code}.jpg`;

  const adminUrl = `${SCHOOL_APP_URL}/admin/associati/${order.beneficiary_member_id}`;
  const totalLabel = formatEuroFromCents(order.total_centesimi);
  const quotaLabel = formatEuroFromCents(order.quota_centesimi);
  const packsLabel = formatEuroFromCents(order.packs_centesimi);

  const buyerText = [
    `Ciao ${order.buyer_first_name},`,
    "",
    "Grazie! Il pagamento del regalo musica è andato a buon fine.",
    "",
    `Codice ordine: ${order.voucher_code}`,
    `Totale: ${totalLabel} (quota ${order.fiscal_year} ${quotaLabel} + pacchetti ${packsLabel})`,
    "",
    deliveryLine,
    "",
    `Beneficiario: ${recipientName} — ${order.recipient_email}`,
    "",
    order.delivery_mode === "email"
      ? "Trovi il buono in allegato: potrai inoltrarlo o stamparlo quando vuoi."
      : "Prepara il buono in sede: la segreteria ha ricevuto i dettagli per la stampa sulla pergamena.",
    "",
    "Il destinatario dovrà completare l'iscrizione associativa prima di usare le ore.",
    "",
    "MusicPro School",
  ].join("\n");

  const buyerHtmlBody = [
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a1a1a;">Grazie <strong>${escapeHtml(order.buyer_first_name)}</strong>! Il pagamento è andato a buon fine.</p>`,
    detailTable([
      ["Codice ordine", order.voucher_code],
      ["Totale", totalLabel],
      ["Quota anno", `${order.fiscal_year} — ${quotaLabel}`],
      ["Pacchetti", `${order.pack_count} × 4 ore — ${packsLabel}`],
      ["Beneficiario", `${recipientName} — ${order.recipient_email}`],
      ["Consegna", order.delivery_mode === "pickup" ? "Ritiro in sede (pergamena)" : "Email a te"],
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

  const buyerMail = await sendEnrollmentEmail({
    to: [order.buyer_email],
    subject: `Regalo musica confermato — ${order.voucher_code}`,
    text: buyerText,
    html: buyerHtml,
    attachments:
      order.delivery_mode === "email"
        ? [
            {
              filename: voucherFilename,
              content: voucherBase64,
              content_type: "image/jpeg",
            },
          ]
        : undefined,
  });

  const segreteriaTo = segreteriaRecipients();
  if (segreteriaTo.length > 0) {
    const segText = [
      "Nuovo regalo musica pagato online.",
      deliveryLine,
      `Acquirente: ${buyerName} — ${order.buyer_email} — ${order.buyer_phone}`,
      `Beneficiario: ${recipientName} — ${order.recipient_email} — ${order.recipient_phone}`,
      `Sul buono: ${order.lesson_count} LEZIONI — ${order.instrument_label}`,
      `Pacchetti in sospeso (wallet): ${order.pending_pack_count}`,
      `Codice: ${order.voucher_code}`,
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
        ["Beneficiario", `${recipientName} — ${order.recipient_email} — ${order.recipient_phone}`],
        ["Sul buono", `${order.lesson_count} LEZIONI — ${order.instrument_label}`],
        ["Quota anno", String(order.fiscal_year)],
        ["Codice ordine", order.voucher_code],
        ["Messaggio", order.personal_message?.trim() || "—"],
      ]),
      `<p style="margin:14px 0 0;font-size:14px;color:#4b5563;">In allegato il file per ${order.delivery_mode === "pickup" ? "stampa in sede" : "archivio segreteria"}.</p>`,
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

    await sendEnrollmentEmail({
      to: segreteriaTo,
      subject: `Regalo musica — ${order.voucher_code} — ${deliveryLine.includes("STAMPA") ? "STAMPA IN SEDE" : "EMAIL acquirente"}`,
      text: segText,
      html: segHtml,
      attachments: [
        {
          filename: voucherFilename,
          content: voucherBase64,
          content_type: "image/jpeg",
        },
      ],
    });
  }

  if (!buyerMail.sent) {
    return {
      success: false,
      message: buyerMail.error || "Invio email acquirente fallito.",
    };
  }

  await service
    .from("music_gift_orders")
    .update({
      emails_sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  return { success: true };
}