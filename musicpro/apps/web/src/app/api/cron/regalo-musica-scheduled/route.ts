import { NextResponse } from "next/server";

import { processDueBeneficiaryGiftEmails } from "@/lib/regalo-musica/gift-beneficiary-scheduled";

export const runtime = "nodejs";

function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization")?.trim() ?? "";
  return auth === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ success: false, message: "Non autorizzato." }, {
      status: 401,
    });
  }

  const result = await processDueBeneficiaryGiftEmails();
  return NextResponse.json({ success: true, ...result });
}