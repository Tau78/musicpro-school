import { NextRequest, NextResponse } from "next/server";

import { verifyMobileSessionHandoff } from "@/lib/auth/mobile-session";
import { createServerClient } from "@musicpro/database";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const handoff = request.nextUrl.searchParams.get("handoff");
  const payload = verifyMobileSessionHandoff(handoff);

  if (!payload) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "?error=mobile_session_expired";
    return NextResponse.redirect(loginUrl);
  }

  const destination = new URL(payload.next, request.url);
  let response = NextResponse.redirect(destination);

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
    access_token: payload.accessToken,
    refresh_token: payload.refreshToken,
  });

  if (error) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "?error=mobile_session_failed";
    return NextResponse.redirect(loginUrl);
  }

  return response;
}