import { NextResponse } from "next/server";

import { getCurrentMemberWithRoles } from "@musicpro/database";

import { submitLoggedInAssociateEnrollmentModule } from "@/lib/iscrizione/enrollment-service";
import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const dynamic = "force-dynamic";

interface Body {
  signaturePngBase64?: string;
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json(
      { success: false, message: "Body JSON non valido." },
      { status: 400 },
    );
  }

  const signature = body.signaturePngBase64?.trim() ?? "";
  if (!signature) {
    return NextResponse.json(
      { success: false, message: "Firma digitale obbligatoria." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);
  if (!member) {
    return NextResponse.json(
      { success: false, message: "Sessione non valida." },
      { status: 401 },
    );
  }

  const status = await getMembershipStatus(supabase, member.id);
  if (!status.formCompleted) {
    return NextResponse.json(
      {
        success: false,
        message: "Completa prima l’anagrafica (codice fiscale e dati obbligatori).",
      },
      { status: 400 },
    );
  }
  if (!status.quotaPaid) {
    return NextResponse.json(
      {
        success: false,
        message: "Versa prima la quota associativa dell’anno in corso.",
      },
      { status: 400 },
    );
  }

  const service = createServiceRoleClient();
  const { data: memberRow, error: memberErr } = await service
    .from("members")
    .select("*")
    .eq("id", member.id)
    .maybeSingle();

  if (memberErr || !memberRow) {
    return NextResponse.json(
      { success: false, message: "Profilo associato non trovato." },
      { status: 404 },
    );
  }

  try {
    const result = await submitLoggedInAssociateEnrollmentModule(
      memberRow,
      signature,
    );
    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          message:
            ("message" in result && result.message) ||
            "Salvataggio modulo non riuscito.",
          code: "code" in result ? result.code : undefined,
        },
        { status: 400 },
      );
    }
    return NextResponse.json({
      success: true,
      message:
        ("message" in result && result.message) ||
        "Modulo firmato e inviato correttamente.",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, message }, { status: 400 });
  }
}