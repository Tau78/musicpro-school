import { createServerClient } from "@musicpro/database";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

interface Body {
  access_token?: string;
  refresh_token?: string;
}

/** Imposta i cookie SSR per la versione Safari 12, senza passare dal sito attuale. */
export async function POST(request: NextRequest) {
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    body = {};
  }

  const accessToken = String(body.access_token || "").trim();
  const refreshToken = String(body.refresh_token || "").trim();
  if (!accessToken || !refreshToken) {
    return NextResponse.json(
      { success: false, message: "Sessione incompleta." },
      { status: 400 },
    );
  }

  let response = NextResponse.json({ success: true });
  const supabase = createServerClient({
    getAll() {
      return request.cookies.getAll();
    },
    setAll(cookiesToSet) {
      cookiesToSet.forEach(({ name, value, options }) => {
        response.cookies.set(name, value, options);
      });
    },
  });

  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });

  if (error) {
    return NextResponse.json(
      { success: false, message: "Sessione non valida." },
      { status: 401 },
    );
  }

  return response;
}
