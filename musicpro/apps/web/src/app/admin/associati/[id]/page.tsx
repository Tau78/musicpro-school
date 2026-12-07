import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  getLessonSchoolSettings,
  getMemberById,
  getMemberCreditBalance,
  getMemberRoles,
  listAnnualQuotaSettings,
  listMemberAnnualQuotas,
  listMemberCreditTransactions,
  listTeacherAvailability,
  listTeacherTimeOff,
} from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { CollapsibleSection } from "@/components/admin/collapsible-section";
import { MemberCreditsPanel } from "@/components/admin/member-credits-panel";
import { MemberForm } from "@/components/admin/member-form";
import { MemberQuotaInline } from "@/components/admin/member-quota-inline";
import { MemberRolesPanel } from "@/components/admin/member-roles-panel";
import { TeacherDidacticPanel } from "@/components/admin/teacher-didactic-panel";
import { TeacherAvailabilityPanel } from "@/components/lezioni/teacher-availability-panel";
import { getAdminMember } from "@/lib/admin/current-member";
import {
  canAccessMemberDesk,
  canDeleteMembers,
  canManageMembers,
} from "@/lib/admin/roles";
import { loadMemberDidacticData } from "@/lib/admin/load-member-didactic";
import { createClient } from "@/lib/supabase/server";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AssociatoDetailPage({ params }: PageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const currentMember = await getAdminMember();

  if (!currentMember || !canAccessMemberDesk(currentMember.roles)) {
    redirect("/admin/prenotazioni/calendario");
  }

  const fullMemberAdmin = canManageMembers(currentMember.roles);

  const member = await getMemberById(supabase, id);

  if (!member) {
    notFound();
  }

  const [creditBalance, creditTransactions, quotas, quotaSettings, roles] =
    await Promise.all([
      getMemberCreditBalance(supabase, id),
      listMemberCreditTransactions(supabase, id),
      listMemberAnnualQuotas(supabase, { memberId: id }),
      listAnnualQuotaSettings(supabase),
      fullMemberAdmin ? getMemberRoles(supabase, id) : Promise.resolve([]),
    ]);

  const hasDocenteRole =
    fullMemberAdmin && roles.includes(MemberRole.Docente);

  const didactic = hasDocenteRole
    ? await loadMemberDidacticData(supabase, id)
    : null;

  const [availabilitySlots, timeOff, lessonSettings] = hasDocenteRole
    ? await Promise.all([
        listTeacherAvailability(supabase, id),
        listTeacherTimeOff(supabase, id),
        getLessonSchoolSettings(supabase),
      ])
    : [[], [], null];

  return (
    <div className="pb-2">
      <div className="mb-4 sm:mb-6">
        <Link
          href="/admin/associati"
          className="text-sm text-[var(--brand)] hover:underline"
        >
          ← Torna alla rubrica
        </Link>
        <h2 className="mt-2 text-xl font-semibold text-[var(--brand)] sm:text-2xl">
          {member.lastName} {member.firstName}
        </h2>
        {member.isEnrollmentDraft ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Bozza anagrafica — scade il{" "}
            {member.draftExpiresAt
              ? new Date(member.draftExpiresAt).toLocaleDateString("it-IT", {
                  timeZone: "Europe/Rome",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })
              : "—"}{" "}
            (30g)
          </p>
        ) : null}
      </div>

      {fullMemberAdmin ? (
        <>
          <MemberRolesPanel
            memberId={member.id}
            initialRoles={roles}
            currentStaffMemberId={currentMember.id}
            currentStaffRoles={currentMember.roles}
          />

          {hasDocenteRole && didactic ? (
            <TeacherDidacticPanel
              layout="accordion"
              memberId={member.id}
              initialProfile={didactic.initialProfile}
              initialSubjectIds={didactic.initialSubjectIds}
              initialRates={didactic.initialRates}
              subjects={didactic.subjects}
              payRateTypes={didactic.payRateTypes}
              tutorChoices={didactic.tutorChoices}
              initialTutorId={didactic.initialTutorId}
              hasDocenteRole={hasDocenteRole}
              currentStaffMemberId={currentMember.id}
            />
          ) : null}

          <MemberForm
            member={member}
            canDelete={canDeleteMembers(currentMember.roles)}
            quotas={quotas}
            quotaSettings={quotaSettings}
          />
        </>
      ) : (
        <MemberQuotaInline
          memberId={member.id}
          memberFirstName={member.firstName}
          memberEmail={member.email}
          quotas={quotas}
          quotaSettings={quotaSettings}
          enrolledAt={member.enrolledAt}
        />
      )}

      {hasDocenteRole ? (
        <CollapsibleSection
          className="mt-6 sm:mt-8"
          title="Disponibilità"
          description="Fasce orarie settimanali e assenze"
        >
          <TeacherAvailabilityPanel
            memberId={member.id}
            initialSlots={availabilitySlots}
            initialTimeOff={timeOff}
            sundayVisible={lessonSettings?.sundayVisible ?? false}
            gridOpenMinute={lessonSettings?.gridOpenMinute ?? 600}
            gridCloseMinute={lessonSettings?.gridCloseMinute ?? 1380}
          />
        </CollapsibleSection>
      ) : null}

      <MemberCreditsPanel
        memberId={member.id}
        initialBalance={creditBalance}
        initialTransactions={creditTransactions}
      />
    </div>
  );
}
