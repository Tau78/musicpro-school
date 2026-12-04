import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import {
  createMobileSessionHandoff,
  safeMobileWebNextPath,
} from "@/lib/auth/mobile-session";
import { authPublicOrigin } from "@/lib/auth/redirect-url";

export const dynamic = "force-dynamic";

interface Body {
  refresh_token?: string;
  next?: string;
}

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  const accessToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!accessToken) {
    return NextResponse.json(
      { success: false, message: "Token mancante." },
      { status: 401 },
    );
  }

  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    body = {};
  }

  const refreshToken = body.refresh_token?.trim() ?? "";
  if (!refreshToken) {
    return NextResponse.json(
      { success: false, message: "Refresh token mancante." },
      { status: 400 },
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return NextResponse.json(
      { success: false, message: "Configurazione auth assente." },
      { status: 503 },
    );
  }

  const supabase = createSupabaseClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    return NextResponse.json(
      { success: false, message: "Sessione non valida." },
      { status: 401 },
    );
  }

  const next = safeMobileWebNextPath(body.next, "/dashboard");

  let handoff: string;
  try {
    handoff = createMobileSessionHandoff({
      accessToken,
      refreshToken,
      next,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Bridge sessione non configurato." },
      { status: 503 },
    );
  }

  const origin = authPublicOrigin(process.env);
  const url = `${origin}/auth/mobile-session?handoff=${encodeURIComponent(handoff)}`;

  return NextResponse.json({
    success: true,
    url,
    next,
  });
}