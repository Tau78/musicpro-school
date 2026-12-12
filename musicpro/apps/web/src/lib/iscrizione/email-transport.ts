/**
 * Trasporto email iscrizione: Resend se presente, altrimenti SMTP Google Workspace
 * (stesso stack di APP Eventi + OAuth2 quando configurato).
 */
import nodemailer from "nodemailer";

import { recordOutboundEmail } from "@musicpro/database";

import {
  assertWorkspaceSmtpSendAllowed,
  reportWorkspaceSmtpSend,
  workspaceMailboxOnHardStop,
} from "@/lib/email/workspace-mailbox-governor";
import {
  closeGoogleWorkspaceSmtpPool,
  googleSmtpAppPasswordConfigured,
  googleSmtpConfigured,
  googleSmtpOAuthConfigured,
  sendGoogleWorkspaceSmtpMail,
} from "./google-workspace-smtp";

export {
  googleSmtpConfigured,
  googleSmtpOAuthConfigured,
  googleSmtpAppPasswordConfigured,
  closeGoogleWorkspaceSmtpPool,
} from "./google-workspace-smtp";

export function enrollmentFromAddress(): string {
  return (
    process.env.EMAIL_FROM?.trim() ||
    process.env.BOOKING_EMAIL_FROM?.trim() ||
    process.env.GOOGLE_SMTP_FROM?.trim() ||
    (process.env.GOOGLE_SMTP_USER?.trim()
      ? `MusicPro School <${process.env.GOOGLE_SMTP_USER.trim()}>`
      : "MusicPro School <noreply@school.musicproeventi.it>")
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\r\n|\r|\n/g, "<br />");
}

export type EnrollmentAttachment = {
  filename: string;
  /** base64 (Resend) */
  content: string;
  content_type?: string;
};

async function sendViaResend(params: {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: EnrollmentAttachment[];
  timeoutMs: number;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, error: "RESEND_API_KEY assente" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        from: enrollmentFromAddress(),
        to: params.to,
        cc: params.cc?.length ? params.cc : undefined,
        subject: params.subject,
        text: params.text,
        html: params.html || escapeHtml(params.text),
        attachments: params.attachments?.length
          ? params.attachments
          : undefined,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        sent: false,
        error: `Resend HTTP ${res.status}: ${errBody.slice(0, 200)}`,
      };
    }
    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { sent: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaGoogleSmtp(params: {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: EnrollmentAttachment[];
}): Promise<{ sent: boolean; error?: string; smtpMode?: "oauth" | "password" }> {
  if (!googleSmtpConfigured()) {
    return {
      sent: false,
      error: "GOOGLE_SMTP_* (OAuth o App Password) assenti",
    };
  }

  try {
    const { via } = await sendGoogleWorkspaceSmtpMail({
      from: enrollmentFromAddress(),
      to: params.to,
      cc: params.cc?.length ? params.cc : undefined,
      subject: params.subject,
      text: params.text,
      html: params.html || escapeHtml(params.text),
      attachments: params.attachments?.map((a) => ({
        filename: a.filename,
        content: Buffer.from(a.content, "base64"),
        contentType: a.content_type || "application/octet-stream",
      })),
    });
    return { sent: true, smtpMode: via };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[iscrizione] Google SMTP:", message);
    return { sent: false, error: `SMTP: ${message}` };
  }
}

function recipientCount(params: { to: string[]; cc?: string[] }): number {
  const to = params.to.filter((e) => e.trim().length > 0).length;
  const cc = params.cc?.filter((e) => e.trim().length > 0).length ?? 0;
  return Math.max(1, to + cc);
}

function finalizeEmailAttempt(
  params: {
    to: string[];
    cc?: string[];
    subject: string;
    emailLog?: { kind: string; metadata?: Record<string, unknown> };
  },
  outcome: {
    sent: boolean;
    error?: string;
    via?: "resend" | "smtp";
    smtpMode?: "oauth" | "password";
  },
): {
  sent: boolean;
  error?: string;
  via?: "resend" | "smtp";
  smtpMode?: "oauth" | "password";
} {
  const kind = params.emailLog?.kind ?? "unknown";
  const provider =
    outcome.via === "smtp"
      ? "google_smtp"
      : outcome.via === "resend"
        ? "resend"
        : "skipped";

  recordOutboundEmail({
    provider,
    status: outcome.sent ? "sent" : "failed",
    kind,
    to: params.to,
    ccCount: params.cc?.length ?? 0,
    subject: params.subject,
    errorMessage: outcome.error,
    smtpMode: outcome.smtpMode,
    metadata: params.emailLog?.metadata,
  });

  if (provider === "google_smtp") {
    void reportWorkspaceSmtpSend({
      kind,
      recipientCount: recipientCount(params),
      status: outcome.sent ? "sent" : "failed",
      errorSnippet: outcome.error,
      metadata: params.emailLog?.metadata,
    });
    if (!outcome.sent && outcome.error) {
      void workspaceMailboxOnHardStop(outcome.error);
    }
  }

  return outcome;
}

async function sendViaGoogleSmtpGuarded(params: {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: EnrollmentAttachment[];
  emailLog?: { kind: string; metadata?: Record<string, unknown> };
}): Promise<{ sent: boolean; error?: string; smtpMode?: "oauth" | "password" }> {
  const gate = await assertWorkspaceSmtpSendAllowed(recipientCount(params));
  if (!gate.allowed) {
    return {
      sent: false,
      error: `Casella Workspace giornaliera piena (${gate.reason}). Riprova dopo il reset o usa copia link.`,
    };
  }
  return sendViaGoogleSmtp(params);
}

/** Resend se configurato, altrimenti SMTP Google (APP Eventi). */
export async function sendEnrollmentEmail(params: {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: EnrollmentAttachment[];
  timeoutMs?: number;
  /**
   * Prenotazioni sale: solo Google SMTP (Resend è post-V1).
   * Auth / recupero password: omettere → Resend (se RESEND_API_KEY) poi Google.
   */
  preferGoogleSmtp?: boolean;
  /** Audit quota Google / debug 550 (`outbound_email_log`). */
  emailLog?: { kind: string; metadata?: Record<string, unknown> };
}): Promise<{
  sent: boolean;
  error?: string;
  via?: "resend" | "smtp";
  smtpMode?: "oauth" | "password";
}> {
  if (!params.to.length) {
    return finalizeEmailAttempt(params, {
      sent: false,
      error: "Nessun destinatario",
    });
  }

  const timeoutMs = params.timeoutMs ?? 8000;
  if (params.preferGoogleSmtp && googleSmtpConfigured()) {
    const smtp = await sendViaGoogleSmtpGuarded(params);
    return finalizeEmailAttempt(params, {
      ...smtp,
      via: "smtp",
      smtpMode: smtp.smtpMode,
    });
  }

  if (process.env.RESEND_API_KEY?.trim()) {
    const resend = await sendViaResend({ ...params, timeoutMs });
    if (resend.sent) {
      return finalizeEmailAttempt(params, { ...resend, via: "resend" });
    }
    if (googleSmtpConfigured()) {
      const smtp = await sendViaGoogleSmtpGuarded(params);
      if (smtp.sent) {
        return finalizeEmailAttempt(params, {
          ...smtp,
          via: "smtp",
          smtpMode: smtp.smtpMode,
        });
      }
      return finalizeEmailAttempt(params, {
        sent: false,
        error: `${resend.error || "Resend fail"}; ${smtp.error || "SMTP fail"}`,
      });
    }
    return finalizeEmailAttempt(params, resend);
  }

  if (googleSmtpConfigured()) {
    const smtp = await sendViaGoogleSmtpGuarded(params);
    return finalizeEmailAttempt(params, {
      ...smtp,
      via: "smtp",
      smtpMode: smtp.smtpMode,
    });
  }

  return finalizeEmailAttempt(params, {
    sent: false,
    error: "Nessun trasporto email (RESEND_API_KEY o GOOGLE_SMTP_*)",
  });
}

/** Connessione SMTP riutilizzabile per invii massivi (pool). */
export function createGoogleSmtpTransport() {
  if (!googleSmtpAppPasswordConfigured()) return null;
  const creds = {
    user: process.env.GOOGLE_SMTP_USER!.trim(),
    pass: process.env.GOOGLE_SMTP_APP_PASSWORD!.trim().replace(/\s+/g, ""),
  };
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    requireTLS: true,
    pool: true,
    maxConnections: 1,
    auth: creds,
  });
}