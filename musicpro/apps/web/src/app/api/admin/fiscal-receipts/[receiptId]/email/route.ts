import { NextRequest, NextResponse } from "next/server";

import {
  emailFiscalReceiptCopy,
  getCurrentMemberWithRoles,
  getFiscalReceipt,
} from "@musicpro/database";

import { canManageMembers } from "@/lib/admin/roles";
import { ensureGoogleSmtpEmailDeliverer } from "@/lib/email/register-google-smtp-deliverer";
import { bytesToBase64 } from "@/lib/lezioni/issue-receipt-copy";
import { generateFiscalReceiptPdf } from "@/lib/lezioni/fiscal-receipt-pdf";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ receiptId: string }>;
};

/** Invio copia ricevuta dal server (Google SMTP / Resend) — non dal browser. */
export async function POST(_request: NextRequest, context: RouteContext) {
  ensureGoogleSmtpEmailDeliverer();
  const { receiptId } = await context.params;
  if (!receiptId?.trim()) {
    return NextResponse.json(
      { success: false, message: "ID ricevuta mancante" },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Non autenticato" },
      { status: 401 },
    );
  }

  const member = await getCurrentMemberWithRoles(supabase);
  if (!member || !canManageMembers(member.roles)) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato" },
      { status: 403 },
    );
  }

  const service = createServiceRoleClient();
  const receipt = await getFiscalReceipt(service, receiptId);
  if (!receipt) {
    return NextResponse.json(
      { success: false, message: "Ricevuta non trovata" },
      { status: 404 },
    );
  }

  try {
    const pdf = await generateFiscalReceiptPdf(receipt);
    const result = await emailFiscalReceiptCopy(service, {
      receiptId: receipt.id,
      attachments: [
        {
          filename: pdf.filename,
          contentBase64: bytesToBase64(pdf.bytes),
        },
      ],
    });
    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          message: result.errorMessage ?? "Invio ricevuta non riuscito.",
          warnings: result.warnings ?? [],
        },
        { status: 400 },
      );
    }
    return NextResponse.json({
      success: true,
      receiptId: result.id,
      warnings: result.warnings ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error ? err.message : "Impossibile generare/inviare il PDF.",
      },
      { status: 500 },
    );
  }
}
