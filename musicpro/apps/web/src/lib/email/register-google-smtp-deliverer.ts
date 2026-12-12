import "server-only";

import { registerEmailDeliverer } from "@musicpro/database";

import { sendEnrollmentEmail } from "@/lib/iscrizione/email-transport";

let registered = false;

/** Collega Google SMTP (già su Vercel) a `sendSingleEmail` / ricevute. */
export function ensureGoogleSmtpEmailDeliverer(): void {
  if (registered) return;
  registered = true;

  registerEmailDeliverer(async (params) => {
    const result = await sendEnrollmentEmail({
      to: [params.to],
      cc: params.cc,
      subject: params.subject,
      text: params.body,
      html: params.html,
      preferGoogleSmtp: true,
      emailLog: { kind: "registered_deliverer" },
      attachments: params.attachments?.map((file) => ({
        filename: file.filename,
        content: file.contentBase64,
        content_type: "application/octet-stream",
      })),
    });

    if (result.sent) return { ok: true };
    return {
      ok: false,
      error: result.error ?? "Invio email non riuscito.",
      skipped: !result.error,
    };
  });
}
