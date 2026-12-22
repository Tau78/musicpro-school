import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Chiavi pubbliche già esposte al browser del sito attuale. */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  if (!url || !anonKey) {
    return NextResponse.json(
      { success: false, message: "Configurazione assente." },
      { status: 503 },
    );
  }
  return NextResponse.json({ success: true, url, anonKey });
}
