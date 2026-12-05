import Link from "next/link";
import { redirect } from "next/navigation";

import {
  formatCreditsCount,
  getCurrentMemberWithRoles,
  getMemberById,
  getMemberCreditBalance,
  getTeacherProfile,
  listAnnualQuotaSettings,
  listMemberAnnualQuotas,
  listMyBands,
  listReimbursements,
  listTutorWards,
} from "@musicpro/database";
import {
  APP_NAME,
  MEMBER_ROLE_LABELS,
  MemberRole,
} from "@musicpro/shared";

import { AssociatePageShell } from "@/components/associate/associate-page-shell";
import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { MemberProfileHero } from "@/components/associate/member-profile-hero";
import { MemberQuotaPanel } from "@/components/associate/member-quota-panel";
import { MemberSettingsSection } from "@/components/associate/member-settings-section";
import { NextActionBanner } from "@/components/associate/next-action-banner";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { DeleteAccountButton } from "@/components/auth/delete-account-button";
import { PasskeySettings } from "@/components/auth/passkey-settings";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { MailingOptInToggle } from "@/components/dashboard/mailing-opt-in-toggle";
import { TeacherWeeklyScheduleEmailToggle } from "@/components/dashboard/teacher-weekly-schedule-toggle";
import { MyReimbursements } from "@/components/dashboard/my-reimbursements";
import { MemberBandNameForm } from "@/components/dashboard/member-band-name-form";
import { ProfileSettingsForm } from "@/components/dashboard/profile-settings-form";
import { canAccessAdmin } from "@/lib/admin/roles";
import { getUiContext } from "@/lib/admin/ui-view.server";
import {
  getMembershipStatus,
  isAssociatoMember,
} from "@/lib/membership";
import { createClient } from "@/lib/supabase/server";

const PRIVACY_URL = "https://www.musicproeventi.it/privacy";

function enrollmentHasSignature(payload: unknown): boolean {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return false;
  }
  return Boolean(
    String((payload as { signatureData?: string }).signatureData ?? "").trim(),
  );
}

export default async function DashboardImpostazioniPage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?error=member_not_linked");
  }

  const ui = await getUiContext(member.roles);
  const showQuotaUi = isAssociatoMember(ui.roles);
  const showPersonalCredits = !ui.switching || ui.view === "associato";
  const showMyNotule = !ui.switching || ui.view === "docente";
  const isDocente = member.roles.includes(MemberRole.Docente);

  const [
    profile,
    myReimbursements,
    myBands,
    creditBalance,
    quotaStatus,
    quotas,
    quotaSettings,
    tutorWards,
    membershipStatus,
    teacherProfile,
  ] = await Promise.all([
    getMemberById(supabase, member.id),
    listReimbursements(supabase, { memberId: member.id }),
    listMyBands(supabase).catch(() => []),
    getMemberCreditBalance(supabase, member.id).catch(() => null),
    showQuotaUi
      ? getMembershipStatus(supabase, member.id)
      : Promise.resolve(null),
    showQuotaUi
      ? listMemberAnnualQuotas(supabase, { memberId: member.id })
      : Promise.resolve([]),
    showQuotaUi
      ? listAnnualQuotaSettings(supabase)
      : Promise.resolve([]),
    listTutorWards(supabase, member.id).catch(() => []),
    getMembershipStatus(supabase, member.id).catch(() => null),
    isDocente
      ? getTeacherProfile(supabase, member.id).catch(() => null)
      : Promise.resolve(null),
  ]);

  const inAdminShell = canAccessAdmin(ui.roles);
  const detail = profile ?? null;

  let enrollmentModuleSigned: boolean | null = null;
  if (showQuotaUi && membershipStatus && membershipStatus.quotaPaid) {
    const { data: enrollmentRow } = await supabase
      .from("enrollments")
      .select("form_payload")
      .eq("member_id", member.id)
      .eq("fiscal_year", membershipStatus.fiscalYear)
      .limit(1)
      .maybeSingle();
    if (membershipStatus.formalEnrollmentModuleMissing) {
      enrollmentModuleSigned = false;
    } else {
      enrollmentModuleSigned = enrollmentHasSignature(
        enrollmentRow?.form_payload,
      );
    }
  }

  const founderBands = myBands.filter((band) => band.myRole === "founder");
  const editableFounderBand =
    founderBands.length === 1 ? founderBands[0] : null;
  const memberOnlyBand =
    !editableFounderBand && myBands.length === 1 ? myBands[0] : null;
  const primaryBand =
    editableFounderBand?.name ?? memberOnlyBand?.name ?? myBands[0]?.name ?? null;
  const canEditBandName = Boolean(editableFounderBand);
  const roomCredits =
    showPersonalCredits && creditBalance && creditBalance.available > 0
      ? creditBalance.available
      : null;

  const contactSummary = [member.email, detail?.phone].filter(Boolean).join(" · ");
  const quotaSummary = quotaStatus
    ? quotaStatus.quotaPaid
      ? `${quotaStatus.fiscalYear} in regola`
      : `${quotaStatus.fiscalYear} da versare`
    : undefined;

  const body = (
    <div className={`space-y-4 ${inAdminShell ? "mx-auto max-w-3xl" : ""}`}>
      <header>
        {!inAdminShell ? (
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-accent)]">
            {APP_NAME}
          </p>
        ) : null}
        <h1 className="font-display text-2xl font-semibold text-[var(--brand)] sm:text-3xl">
          La mia scheda
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Profilo, quota e accesso
        </p>
      </header>

      {membershipStatus && !membershipStatus.formCompleted ? (
        <NextActionBanner
          title="Anagrafica incompleta, inserisci i dati mancanti"
          description="Serve il codice fiscale (e il modulo firmato) per chiudere l’iscrizione."
          href="#dati-personali"
          ctaLabel="Completa dati"
        />
      ) : null}

      <MemberProfileHero
        firstName={detail?.firstName ?? member.firstName}
        lastName={detail?.lastName ?? member.lastName}
        memberNumber={member.memberNumber}
        quotaPaid={quotaStatus?.quotaPaid ?? null}
        fiscalYear={quotaStatus?.fiscalYear ?? null}
      />

      <MemberSettingsSection
        id="contatti"
        title="Contatti"
        description="Email, telefono e collegamenti rapidi"
        summary={contactSummary || "—"}
        icon="📇"
        defaultOpen
      >
        <dl className="space-y-2 text-sm">
          <div>
            <dt className="text-neutral-500">Email</dt>
            <dd className="font-medium text-neutral-900 break-all">
              {member.email ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-neutral-500">Telefono</dt>
            <dd className="font-medium text-neutral-900">
              {detail?.phone?.trim() || "—"}
            </dd>
          </div>
          {primaryBand ? (
            <div>
              <dt className="text-neutral-500">Band</dt>
              <dd className="font-medium text-[var(--brand)]">{primaryBand}</dd>
            </div>
          ) : null}
          {roomCredits != null ? (
            <div>
              <dt className="text-neutral-500">Crediti sale</dt>
              <dd>
                <Link
                  href="/dashboard/shop#storico"
                  className="font-medium text-[var(--brand-accent)] hover:underline"
                >
                  {formatCreditsCount(roomCredits)} · saldo e movimenti
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>
        <p className="mt-4 text-sm text-neutral-600">
          Puoi modificare questi dati nella sezione{" "}
          <a
            href="#dati-personali"
            className="font-medium text-[var(--brand)] underline-offset-2 hover:underline"
          >
            Anagrafica
          </a>
          .
        </p>
      </MemberSettingsSection>

      {quotaStatus ? (
        <MemberSettingsSection
          id="quota"
          title="Quota associativa"
          description="Storico versamenti e anno in corso"
          summary={quotaSummary}
          icon="💳"
          defaultOpen={!quotaStatus.quotaPaid}
          badge={
            quotaStatus.quotaPaid ? (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-medium text-green-800">
                Ok
              </span>
            ) : (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                Da versare
              </span>
            )
          }
          accentClass="from-emerald-500/[0.08]"
        >
          <MemberQuotaPanel
            embedded
            {...quotaStatus}
            quotas={quotas}
            quotaSettings={quotaSettings}
            enrolledAt={detail?.enrolledAt ?? null}
          />
        </MemberSettingsSection>
      ) : null}

      <MemberSettingsSection
        id="dati-personali"
        title="Anagrafica"
        description="Dati personali usati dalla segreteria"
        summary={[
          detail?.taxCode?.trim()
            ? `CF ${detail.taxCode.trim()}`
            : "Codice fiscale da completare",
          enrollmentModuleSigned === null
            ? null
            : enrollmentModuleSigned
              ? "Modulo firmato: presente"
              : "Modulo firmato: assente",
        ]
          .filter(Boolean)
          .join(" · ")}
        icon="🪪"
        defaultOpen={Boolean(membershipStatus && !membershipStatus.formCompleted)}
      >
        {enrollmentModuleSigned !== null ? (
          <div
            className={`mb-4 rounded-lg border px-3 py-2.5 text-sm ${
              enrollmentModuleSigned
                ? "border-green-200 bg-green-50 text-green-900"
                : "border-amber-200 bg-amber-50 text-amber-950"
            }`}
          >
            <span className="font-medium">
              Modulo di iscrizione firmato:{" "}
              {enrollmentModuleSigned ? "presente" : "assente"}
            </span>
            {!enrollmentModuleSigned ? (
              <span className="mt-1 block text-xs font-normal">
                <Link href="/onboarding/modulo" className="font-medium underline">
                  Firma il modulo
                </Link>{" "}
                per l&apos;archivio associativo.
              </span>
            ) : null}
          </div>
        ) : null}
        <ProfileSettingsForm
          initial={{
            memberId: member.id,
            firstName: detail?.firstName ?? member.firstName,
            lastName: detail?.lastName ?? member.lastName,
            phone: detail?.phone ?? null,
            addressStreet: detail?.addressStreet ?? null,
            addressPostalCode: detail?.addressPostalCode ?? null,
            addressCity: detail?.addressCity ?? null,
            addressProvince: detail?.addressProvince ?? null,
            birthDate: detail?.birthDate ?? null,
            birthPlace: detail?.birthPlace ?? null,
            birthProvince: detail?.birthProvince ?? null,
            taxCode: detail?.taxCode ?? null,
          }}
        />
      </MemberSettingsSection>

      {tutorWards.length > 0 ? (
        <MemberSettingsSection
          id="tutorati"
          title="Tutorati"
          description="Anagrafica dei tuoi tutorati"
          summary={`${tutorWards.length} ${tutorWards.length === 1 ? "allievo" : "allievi"}`}
          icon="👨‍👧"
        >
          <div className="space-y-4">
            {tutorWards.map((ward) => {
              const incomplete =
                ward.isEnrollmentDraft || !String(ward.taxCode || "").trim();
              return (
                <div
                  key={ward.id}
                  className="rounded-xl border border-neutral-200 bg-neutral-50/80 p-3 sm:p-4"
                >
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--brand)]">
                      {ward.lastName} {ward.firstName}
                    </p>
                    {incomplete ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-950">
                        Incompleta
                      </span>
                    ) : null}
                  </div>
                  <ProfileSettingsForm
                    tutorMemberId={member.id}
                    initial={{
                      memberId: ward.id,
                      firstName: ward.firstName,
                      lastName: ward.lastName,
                      phone: ward.phone,
                      addressStreet: ward.addressStreet,
                      addressPostalCode: ward.addressPostalCode,
                      addressCity: ward.addressCity,
                      addressProvince: ward.addressProvince,
                      birthDate: ward.birthDate,
                      birthPlace: ward.birthPlace,
                      birthProvince: ward.birthProvince,
                      taxCode: ward.taxCode,
                    }}
                  />
                </div>
              );
            })}
          </div>
        </MemberSettingsSection>
      ) : null}

      <MemberSettingsSection
        id="comunicazioni"
        title="Comunicazioni"
        description="Email informative dall’associazione"
        summary={detail?.mailingOptIn !== false ? "Aggiornamenti attivi" : "Disiscritto"}
        icon="✉️"
      >
        <div className="space-y-5">
          <MailingOptInToggle
            memberId={member.id}
            initialOptIn={detail?.mailingOptIn ?? true}
          />
          {isDocente ? (
            <TeacherWeeklyScheduleEmailToggle
              initialEnabled={teacherProfile?.weeklyScheduleEmail ?? false}
            />
          ) : null}
        </div>
      </MemberSettingsSection>

      <MemberSettingsSection
        id="sicurezza"
        title="Accesso e sicurezza"
        description="Password, passkey e privacy"
        icon="🔐"
      >
        <div className="space-y-5">
          <div>
            <h3 className="text-sm font-medium text-neutral-800">Privacy</h3>
            <a
              href={PRIVACY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex text-sm font-medium text-[var(--brand)] underline-offset-2 hover:underline"
            >
              Apri informativa privacy
            </a>
          </div>
          <div>
            <h3 className="text-sm font-medium text-neutral-800">Password</h3>
            <div className="mt-2">
              <ChangePasswordForm />
            </div>
          </div>
          <div>
            <h3 className="text-sm font-medium text-neutral-800">Accesso rapido</h3>
            <div className="mt-2">
              <PasskeySettings />
            </div>
          </div>
          <DeleteAccountButton />
        </div>
      </MemberSettingsSection>

      <MemberSettingsSection
        id="ruoli"
        title="I tuoi ruoli"
        summary={
          member.roles.length > 0
            ? member.roles
                .map((role) => MEMBER_ROLE_LABELS[role as MemberRole])
                .join(", ")
            : "Nessun ruolo"
        }
        icon="🏷️"
      >
        {member.roles.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {member.roles.map((role) => (
              <li
                key={role}
                className="rounded-full bg-[var(--brand)]/10 px-3 py-1 text-sm font-medium text-[var(--brand)]"
              >
                {MEMBER_ROLE_LABELS[role as MemberRole]}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-600">
            Nessun ruolo assegnato. Contatta la segreteria.
          </p>
        )}
      </MemberSettingsSection>

      {showMyNotule ? (
        <MemberSettingsSection
          id="notule"
          title="Le mie notule"
          description="Firma notule di rimborso spese"
          summary={`${myReimbursements.reimbursements.length} in elenco`}
          icon="📄"
          accentClass="from-[var(--brand-accent)]/[0.12]"
        >
          <MyReimbursements initialRows={myReimbursements.reimbursements} />
        </MemberSettingsSection>
      ) : null}

      {showPersonalCredits ? (
        <MemberSettingsSection
          id="band-crediti"
          title="Band e crediti"
          description="Nome in calendario e shop crediti"
          summary={primaryBand ?? "Shop crediti sale"}
          icon="🎸"
        >
          <div className="space-y-4">
            <div>
              <p className="text-sm text-neutral-600">
                Il nome compare sulle prenotazioni sale (al posto del tuo nome).
              </p>
              <MemberBandNameForm
                initialName={primaryBand}
                canEdit={canEditBandName || founderBands.length === 0}
              />
              <Link
                href="/dashboard/band"
                className="mt-3 inline-flex text-sm font-medium text-[var(--brand)] underline-offset-2 hover:underline"
              >
                Gestione band avanzata
              </Link>
            </div>
            <div className="border-t border-neutral-100 pt-4">
              <p className="text-sm font-medium text-[var(--brand)]">Shop crediti</p>
              <p className="mt-1 text-sm text-neutral-600">
                Pacchetti crediti per le prenotazioni sale.
              </p>
              <Link
                href="/dashboard/shop"
                className="btn-brand mt-3 inline-flex min-h-[44px] items-center rounded-lg px-4 py-2.5 text-sm font-medium text-white hover:opacity-90"
              >
                Vai allo shop
              </Link>
            </div>
          </div>
        </MemberSettingsSection>
      ) : null}

      <MemberSettingsSection
        id="sessione"
        title="Sessione"
        description="Uscita dall’area riservata"
        icon="🚪"
        accentClass="from-neutral-500/[0.08]"
      >
        <p className="text-sm text-neutral-600">
          Chiudi la sessione su questo dispositivo e torna al login.
        </p>
        <SignOutButton
          label="Esci / Cambia utente"
          loadingLabel="Uscita…"
          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-800 touch-manipulation hover:bg-neutral-50 disabled:opacity-60 sm:w-auto"
        />
      </MemberSettingsSection>
    </div>
  );

  if (inAdminShell) {
    return body;
  }

  return (
    <AssociatePageShell actions={<AssociateHeaderNav />}>
      {body}
    </AssociatePageShell>
  );
}