import type { SupabaseClient } from "@supabase/supabase-js";

import {
  associatoOnboardingRedirectPath,
  currentFiscalYear,
  evaluateTutorAccessGate,
  type Database,
} from "@musicpro/database";

import { MemberRole, type MemberRoleValue } from "@musicpro/shared";

type AssociatoGateClient = SupabaseClient<Database>;

export function shouldSkipAssociatoOnboardingGate(
  roles: MemberRoleValue[],
): boolean {
  return (
    !roles.includes(MemberRole.Associato) ||
    roles.includes(MemberRole.Admin) ||
    roles.includes(MemberRole.Docente) ||
    roles.includes(MemberRole.Segreteria) ||
    roles.includes(MemberRole.Collaboratore)
  );
}

export async function resolveAssociatoOnboardingRedirect(
  client: AssociatoGateClient,
  memberId: string,
): Promise<ReturnType<typeof associatoOnboardingRedirectPath>> {
  const gate = await evaluateTutorAccessGate(
    client,
    memberId,
    currentFiscalYear(),
  );
  return associatoOnboardingRedirectPath(gate);
}

/** Path relativi dove applicare il gate quota/anagrafica (associato puro). */
export function pathnameRequiresAssociatoOnboardingGate(pathname: string): boolean {
  if (pathname.startsWith("/dashboard")) {
    return true;
  }
  if (pathname === "/prenotazioni" || pathname.startsWith("/prenotazioni/mie")) {
    return true;
  }
  return false;
}

export function safeRelativeRedirectPath(
  value: string | null | undefined,
): string | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  return trimmed;
}

/** Propaga ?redirect= attraverso step onboarding → quota. */
export function appendOnboardingReturnHref(
  basePath: string,
  returnAfter: string | null | undefined,
): string {
  const safe = safeRelativeRedirectPath(returnAfter);
  if (!safe) {
    return basePath;
  }
  const params = new URLSearchParams();
  params.set("redirect", safe);
  return `${basePath}?${params.toString()}`;
}