import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { MemberRole, type MemberRoleValue } from "@musicpro/shared";

import {
  pathnameRequiresAssociatoOnboardingGate,
  resolveAssociatoOnboardingRedirect,
  safeRelativeRedirectPath,
  shouldSkipAssociatoOnboardingGate,
} from "@/lib/associato-onboarding-redirect";

const PUBLIC_PATHS = [
  "/app",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/auth/confirm",
  "/prenotazioni",
  "/regala-musica",
  "/musicproschoolapp.html",
];
const AUTH_PATHS = ["/login", "/signup"];
const PROTECTED_PREFIXES = ["/dashboard", "/admin"];
const ONBOARDING_PATHS = ["/onboarding", "/invite"];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) {
    return true;
  }
  if (pathname.startsWith("/regala-musica/")) {
    return true;
  }

  return ONBOARDING_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isOnboardingPath(pathname: string): boolean {
  return ONBOARDING_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function nextWithPath(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

function onboardingRedirectResponse(
  request: NextRequest,
  onboardingPath: string,
  returnAfter?: string | null,
) {
  const onboardingUrl = request.nextUrl.clone();
  onboardingUrl.pathname = onboardingPath;
  onboardingUrl.search = "";
  const safeReturn = safeRelativeRedirectPath(returnAfter);
  if (
    safeReturn &&
    safeReturn !== onboardingPath &&
    !isOnboardingPath(safeReturn)
  ) {
    onboardingUrl.searchParams.set("redirect", safeReturn);
  }
  return NextResponse.redirect(onboardingUrl);
}

async function associatoGateRedirect(
  request: NextRequest,
  supabase: ReturnType<typeof createServerClient>,
  userId: string,
  intendedPath: string,
): Promise<NextResponse | null> {
  const { data: member } = await supabase
    .from("members")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!member?.id) {
    return null;
  }

  const { data: roleRows } = await supabase
    .from("member_roles")
    .select("role")
    .eq("member_id", member.id)
    .is("revoked_at", null);

  const roles = (roleRows ?? []).map((row) => row.role as MemberRoleValue);
  if (shouldSkipAssociatoOnboardingGate(roles)) {
    return null;
  }

  const onboardingRedirect = await resolveAssociatoOnboardingRedirect(
    supabase,
    member.id,
  );
  if (!onboardingRedirect) {
    return null;
  }

  return onboardingRedirectResponse(
    request,
    onboardingRedirect,
    intendedPath,
  );
}

export async function updateSession(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return nextWithPath(request);
  }

  let supabaseResponse = nextWithPath(request);

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: {
          name: string;
          value: string;
          options?: Record<string, unknown>;
        }[],
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = nextWithPath(request);
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  if (!user && isProtectedPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set(
      "redirect",
      `${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(loginUrl);
  }

  if (!user && isOnboardingPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set(
      "redirect",
      `${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(loginUrl);
  }

  if (user && AUTH_PATHS.includes(pathname)) {
    const redirectParam = request.nextUrl.searchParams.get("redirect");
    const destination =
      safeRelativeRedirectPath(redirectParam) ?? "/dashboard";
    const destUrl = new URL(destination, request.nextUrl.origin);
    const destPath = `${destUrl.pathname}${destUrl.search}`;

    if (
      !isOnboardingPath(destUrl.pathname) &&
      pathnameRequiresAssociatoOnboardingGate(destUrl.pathname)
    ) {
      const gateResponse = await associatoGateRedirect(
        request,
        supabase,
        user.id,
        destPath,
      );
      if (gateResponse) {
        return gateResponse;
      }
    }

    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = destUrl.pathname;
    targetUrl.search = destUrl.search;
    return NextResponse.redirect(targetUrl);
  }

  if (
    user &&
    pathnameRequiresAssociatoOnboardingGate(pathname)
  ) {
    const intended = `${pathname}${request.nextUrl.search}`;
    const gateResponse = await associatoGateRedirect(
      request,
      supabase,
      user.id,
      intended,
    );
    if (gateResponse) {
      return gateResponse;
    }
  }

  if (!user && pathname === "/" && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}