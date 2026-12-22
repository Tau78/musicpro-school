import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { currentFiscalYear, evaluateTutorAccessGate } from "@musicpro/database";

import { MemberRole, type MemberRoleValue } from "@musicpro/shared";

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

function shouldSkipOnboardingCheck(roles: MemberRoleValue[]): boolean {
  return (
    roles.includes(MemberRole.Admin) ||
    roles.includes(MemberRole.Docente) ||
    roles.includes(MemberRole.Segreteria) ||
    roles.includes(MemberRole.Collaboratore)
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
      redirectParam &&
      redirectParam.startsWith("/") &&
      !redirectParam.startsWith("//")
        ? redirectParam
        : "/dashboard";
    const destUrl = new URL(destination, request.nextUrl.origin);
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = destUrl.pathname;
    targetUrl.search = destUrl.search;
    return NextResponse.redirect(targetUrl);
  }

  if (
    user &&
    pathname.startsWith("/dashboard")
  ) {
    const { data: member } = await supabase
      .from("members")
      .select("id, tax_code, gdpr_consent, enrolled_at, is_enrollment_draft")
      .eq("user_id", user.id)
      .maybeSingle();

    if (member?.id) {
      const { data: roleRows } = await supabase
        .from("member_roles")
        .select("role")
        .eq("member_id", member.id)
        .is("revoked_at", null);

      const roles = (roleRows ?? []).map(
        (row) => row.role as MemberRoleValue,
      );

      const isAssociato = roles.includes(MemberRole.Associato);
      const skipCheck = shouldSkipOnboardingCheck(roles);

      // Associati puri: form (CF+firma) + quota. Staff/docenti non bloccati.
      // Tutore con tutorati: entra in dashboard anche senza quota propria, così
      // può vedere i corsi del minore (la quota del minore non blocca la lettura).
      if (isAssociato && !skipCheck) {
        const gate = await evaluateTutorAccessGate(
          supabase,
          member.id,
          currentFiscalYear(),
        );

        if (!gate.onboardingComplete) {
          const onboardingUrl = request.nextUrl.clone();
          onboardingUrl.pathname = gate.hasTutorWards
            ? "/onboarding/tutore"
            : "/onboarding";
          onboardingUrl.search = "";
          return NextResponse.redirect(onboardingUrl);
        }
      }
    }
  }

  if (!user && pathname === "/" && !isPublicPath(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}
