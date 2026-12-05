import { redirect } from "next/navigation";

import {
  currentFiscalYear,
  getCurrentMemberWithRoles,
  getMemberById,
} from "@musicpro/database";
import { APP_NAME } from "@musicpro/shared";

import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { EnrollmentModuleSignClient } from "@/components/onboarding/enrollment-module-sign-client";
import { OnboardingProfileSection } from "@/components/onboarding/onboarding-profile-section";
import { getMembershipStatus } from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

function formText(value: unknown): string {
  return String(value ?? "").trim();
}

function signatureFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const sig = formText((payload as { signatureData?: string }).signatureData);
  return sig || null;
}

function formatAnagraficaLine(detail: Awaited<ReturnType<typeof getMemberById>>) {
  const parts = [
    detail?.addressStreet,
    [detail?.addressPostalCode, detail?.addressCity].filter(Boolean).join(" "),
    detail?.taxCode ? `CF ${detail.taxCode}` : null,
    detail?.phone,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Controlla che indirizzo e CF siano corretti.";
}

export default async function OnboardingModuloPage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?redirect=/onboarding/modulo");
  }

  const [status, detail] = await Promise.all([
    getMembershipStatus(supabase, member.id),
    getMemberById(supabase, member.id),
  ]);

  if (!status.formCompleted) {
    redirect("/onboarding/form");
  }
  if (!status.quotaPaid) {
    redirect("/onboarding/quota");
  }

  const fiscalYear = currentFiscalYear();
  const { data: enrollmentRow } = await supabase
    .from("enrollments")
    .select("form_payload")
    .eq("member_id", member.id)
    .eq("fiscal_year", fiscalYear)
    .limit(1)
    .maybeSingle();

  const existingSignature = signatureFromPayload(enrollmentRow?.form_payload);

  if (existingSignature && !status.formalEnrollmentModuleMissing) {
    redirect("/dashboard");
  }

  const needsAnagraficaFields =
    !formText(detail?.taxCode) || !detail?.gdprConsent;

  return (
    <main className="min-h-screen">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex min-w-0 max-w-3xl items-center justify-between px-6 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[var(--brand-accent)]">
              {APP_NAME}
            </p>
            <h1 className="truncate text-xl font-semibold text-[var(--brand)]">
              Modulo di iscrizione
            </h1>
          </div>
          <AssociateHeaderNav />
        </div>
      </header>

      <div className="mx-auto max-w-3xl min-w-0 space-y-6 px-6 py-8">
        {needsAnagraficaFields ? (
          <OnboardingProfileSection
            supabase={supabase}
            memberId={member.id}
            firstName={member.firstName}
            lastName={member.lastName}
          />
        ) : (
          <EnrollmentModuleSignClient
            associateLabel={`${member.firstName} ${member.lastName}`}
            existingSignatureData={existingSignature}
            anagraficaSummary={formatAnagraficaLine(detail)}
          />
        )}
      </div>
    </main>
  );
}