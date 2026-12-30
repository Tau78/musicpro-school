import { Suspense } from "react";
import { redirect } from "next/navigation";

import {
  bookingNeedsPayment,
  getCurrentMemberWithRoles,
  getMemberCreditBalance,
  getMyLessonFeesAccess,
  hasActiveCourseEnrollment,
  listLessonsInRange,
  listMyBookings,
  getLessonPackProgress,
  listMyEnrollmentWallets,
  listTutorWards,
  listTutorWardsUnpaidQuota,
  todayInRome,
} from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { AssociatePageShell } from "@/components/associate/associate-page-shell";
import { MemberHome } from "@/components/associate/member-home";
import { MemberQuotaAlert } from "@/components/associate/member-quota-alert";
import { TutorWardQuotaBanner } from "@/components/associate/tutor-ward-quota-banner";
import {
  deadlinePreviewFromFee,
} from "@/components/associate/my-deadlines-card";
import { NextActionBanner } from "@/components/associate/next-action-banner";
import { LessonsUnavailableNotice } from "@/components/lezioni/lessons-unavailable-notice";
import {
  loadTeacherHomeData,
  TeacherHome,
} from "@/components/lezioni/teacher-home";
import { isLessonsModuleEnabled } from "@/lib/lessons-module";
import { StaffDashboardLoading } from "@/components/admin/admin-page-loading";
import { StaffDashboardLoader } from "@/components/dashboard/staff-dashboard-loader";
import { AssociateHeaderNav } from "@/components/dashboard/associate-header-nav";
import { BookingPaymentReturnNotice } from "@/components/prenotazioni/booking-payment-return";
import {
  canAccessAdmin,
  canManageBookings,
  canManageMembers,
} from "@/lib/admin/roles";
import { isStaffUiView } from "@/lib/admin/ui-view";
import { getUiContext } from "@/lib/admin/ui-view.server";
import { getMembershipStatus } from "@/lib/membership";
import {
  buildLessonPackHomeRows,
  type CoursePackMeta,
} from "@/lib/lezioni/associate-lesson-packs";
import { createClient } from "@/lib/supabase/server";
import { formatBookingWhen } from "@/lib/ui/associate-theme";

interface PageProps {
  searchParams: Promise<{
    view?: string;
    date?: string;
    sala?: string;
    docente?: string;
    ambito?: string;
    hl?: string;
    dopoPagamento?: string;
    bookingId?: string;
    pagamentoAnnullato?: string;
    esito?: string;
    info?: string;
  }>;
}

export default async function DashboardPage({ searchParams }: PageProps) {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?error=member_not_linked");
  }

  const params = await searchParams;
  const today = todayInRome();
  const paymentComplete = params.dopoPagamento === "1";
  const paymentBookingId = params.bookingId?.trim() || null;
  const paymentCancelled =
    params.pagamentoAnnullato === "1" ||
    params.esito?.toUpperCase() === "ANNULLO";
  const ui = await getUiContext(member.roles);
  const uiRoles = ui.roles;
  const inAdminShell = canAccessAdmin(uiRoles);

  const lessonsEnabled = isLessonsModuleEnabled();
  const isDocente = uiRoles.includes(MemberRole.Docente);
  const showBookingsCalendar = canManageBookings(uiRoles);
  const showStaffLessons = lessonsEnabled && canManageMembers(uiRoles);
  const showTeacherLessons = lessonsEnabled && isDocente;
  const showLessonsOffNotice =
    !lessonsEnabled &&
    (canManageMembers(uiRoles) || isDocente);
  const lessonsOffNotice =
    !lessonsEnabled &&
    (showLessonsOffNotice || params.info === "lessons_sandbox") ? (
      <LessonsUnavailableNotice />
    ) : null;
  const showOperational =
    showBookingsCalendar || showTeacherLessons || showStaffLessons;
  const showUnifiedCalendar =
    showBookingsCalendar || showStaffLessons || showTeacherLessons;

  const paymentNotice =
    paymentComplete || paymentCancelled ? (
      <BookingPaymentReturnNotice
        bookingId={paymentBookingId}
        paymentCancelled={paymentCancelled && !paymentComplete}
      />
    ) : null;

  const [membershipStatus, tutorWards, unpaidWardQuotas] = await Promise.all([
    getMembershipStatus(supabase, member.id).catch(() => null),
    listTutorWards(supabase, member.id).catch(() => []),
    listTutorWardsUnpaidQuota(supabase, member.id).catch(() => []),
  ]);
  const incompleteWard = tutorWards.find(
    (ward) => ward.isEnrollmentDraft || !String(ward.taxCode || "").trim(),
  );
  const anagraficaBanner =
    isStaffUiView(ui.view)
      ? null
      : membershipStatus != null && !membershipStatus.formCompleted ? (
      <NextActionBanner
        title="Anagrafica incompleta, inserisci i dati mancanti"
        description="Serve il codice fiscale (e il modulo firmato) per chiudere l’iscrizione."
        href="/onboarding/form"
        ctaLabel="Completa dati"
      />
    ) : membershipStatus?.formalEnrollmentModuleMissing ? (
      <NextActionBanner
        title="Firma il modulo di iscrizione"
        description="Controlla l’anagrafica e aggiungi la firma per l’archivio associativo."
        href="/onboarding/modulo"
        ctaLabel="Firma modulo"
      />
    ) : incompleteWard ? (
      <NextActionBanner
        title={`Anagrafica incompleta per ${incompleteWard.firstName} ${incompleteWard.lastName}`}
        description="Come tutore puoi aggiornare i dati del tutorato."
        href="/dashboard/impostazioni#tutorati"
        ctaLabel="Aggiorna dati"
      />
    ) : null;

  const tutorWardQuotaBanner =
    !isStaffUiView(ui.view) &&
    membershipStatus &&
    unpaidWardQuotas.length > 0 ? (
      <TutorWardQuotaBanner
        tutorFirstName={member.firstName}
        fiscalYear={membershipStatus.fiscalYear}
        wards={unpaidWardQuotas}
        href={
          isLessonsModuleEnabled()
            ? "/dashboard/rette"
            : "/dashboard/impostazioni#tutorati"
        }
      />
    ) : null;

  const quotaRenewalBanner =
    !isStaffUiView(ui.view) && membershipStatus?.needsQuotaRenewalBanner ? (
      <MemberQuotaAlert
        variant="landing"
        firstName={member.firstName}
        fiscalYear={membershipStatus.fiscalYear}
        formCompleted={membershipStatus.formCompleted}
        canPayQuota={membershipStatus.canPayQuota}
        quotaPaid={membershipStatus.quotaPaid}
        quotaAmountEur={membershipStatus.quotaAmountEur}
        canSkipOwnQuota={membershipStatus.canSkipOwnQuota}
        returnPath="/dashboard"
      />
    ) : null;

  if (
    lessonsEnabled &&
    showTeacherLessons &&
    !showStaffLessons &&
    !showBookingsCalendar
  ) {
    const teacherHome = (
      <>
        {paymentNotice}
        {lessonsOffNotice}
        {anagraficaBanner}
        {tutorWardQuotaBanner}
        {quotaRenewalBanner}
        <TeacherHome
          firstName={member.firstName}
          actorMemberId={member.id}
          data={await loadTeacherHomeData(member.id)}
        />
      </>
    );
    if (inAdminShell) {
      return <div className="space-y-4">{teacherHome}</div>;
    }
    return (
      <AssociatePageShell actions={<AssociateHeaderNav />}>
        {teacherHome}
      </AssociatePageShell>
    );
  }

  if (!showOperational) {
    const isAllievo =
      lessonsEnabled &&
      (await hasActiveCourseEnrollment(supabase, member.id));
    const feesAccess = lessonsEnabled
      ? await getMyLessonFeesAccess(supabase, member.id).catch(() => ({
          canView: false,
          openFees: [] as Awaited<
            ReturnType<typeof getMyLessonFeesAccess>
          >["openFees"],
        }))
      : { canView: false, openFees: [] as const };
    const canViewFees = feesAccess.canView;
    const openFees = feesAccess.openFees;
    const [associateLessons, upcomingBookings, creditBalance] = await Promise.all([
      isAllievo
        ? listLessonsInRange(supabase, {
            from: today,
            to: addDaysIso(today, 90),
            studentMemberId: member.id,
          })
        : Promise.resolve([]),
      listMyBookings(supabase, member.id, "upcoming"),
      getMemberCreditBalance(supabase, member.id).catch(() => null),
    ]);
    const nextAssociateLesson = associateLessons[0] ?? null;
    const unpaidHomeBooking = upcomingBookings
      .filter(bookingNeedsPayment)
      .slice()
      .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    const nextAssociateBooking =
      unpaidHomeBooking ?? upcomingBookings[0] ?? null;
    const showStudentOnFees =
      new Set(openFees.map((f) => f.memberId)).size > 1;
    const deadlines = openFees.map((fee) =>
      deadlinePreviewFromFee(fee, today, showStudentOnFees),
    );
    const openFeesTotalEur = openFees.reduce(
      (sum, fee) => sum + fee.remainingEur,
      0,
    );

    let lessonPacks: Awaited<
      ReturnType<typeof buildLessonPackHomeRows>
    > = [];
    if (lessonsEnabled && canViewFees) {
      try {
        const wallets = await listMyEnrollmentWallets(supabase);
        const courseIds = [...new Set(wallets.map((w) => w.courseId))];
        const memberIds = [...new Set(wallets.map((w) => w.memberId))];
        const [coursesRes, membersRes] = await Promise.all([
          courseIds.length > 0
            ? supabase
                .from("courses")
                .select("id, is_trial, price_eur, status")
                .in("id", courseIds)
            : Promise.resolve({ data: [], error: null }),
          memberIds.length > 0
            ? supabase
                .from("members")
                .select("id, first_name, last_name")
                .in("id", memberIds)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (!coursesRes.error && !membersRes.error) {
          const courseById = new Map<string, CoursePackMeta>(
            (coursesRes.data ?? []).map((row) => [row.id, row]),
          );
          const memberLabelById = new Map(
            (membersRes.data ?? []).map((row) => [
              row.id,
              `${row.last_name ?? ""} ${row.first_name ?? ""}`.trim(),
            ]),
          );
          lessonPacks = buildLessonPackHomeRows(
            wallets,
            [...openFees],
            courseById,
            memberLabelById,
          );
        }
      } catch {
        lessonPacks = [];
      }
    }

    const nextLessonPack =
      nextAssociateLesson && lessonPacks.length > 0
        ? (() => {
            const row = lessonPacks.find(
              (pack) => pack.courseId === nextAssociateLesson.courseId,
            );
            if (!row) return null;
            return getLessonPackProgress(row.balance, {
              hasOpenPackFee: row.hasOpenPackFee,
            });
          })()
        : null;

    const home = (
      <>
        {paymentNotice}
        {lessonsOffNotice}
        {anagraficaBanner}
        {tutorWardQuotaBanner}
        {quotaRenewalBanner}
        <MemberHome
          firstName={member.firstName}
          showNextLesson={isAllievo}
          showLessonFees={canViewFees}
          deadlines={deadlines}
          openFeesTotalEur={openFeesTotalEur}
          lessonPacks={lessonPacks}
          nextLesson={
            nextAssociateLesson?.startsAt
              ? {
                  subjectName: nextAssociateLesson.subjectName,
                  startsAt: nextAssociateLesson.startsAt,
                  teacherLabel: `${nextAssociateLesson.titularFirstName} ${nextAssociateLesson.titularLastName}`.trim(),
                }
              : null
          }
          nextLessonPack={nextLessonPack}
          nextBooking={
            nextAssociateBooking
              ? {
                  id: nextAssociateBooking.id,
                  roomName: nextAssociateBooking.room?.name ?? "Sala",
                  whenLabel: formatBookingWhen(
                    nextAssociateBooking.start_at,
                    nextAssociateBooking.end_at,
                  ),
                  needsPayment: bookingNeedsPayment(nextAssociateBooking),
                }
              : null
          }
          creditAvailable={creditBalance?.available ?? 0}
        />
      </>
    );

    if (inAdminShell) {
      return <div className="space-y-4">{home}</div>;
    }

    return (
      <AssociatePageShell actions={<AssociateHeaderNav />}>{home}</AssociatePageShell>
    );
  }

  const calendarParams = {
    view: params.view,
    date: params.date,
    sala: params.sala,
    docente: params.docente,
    ambito: params.ambito,
    hl: params.hl,
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {paymentNotice}
      {lessonsOffNotice}
      {anagraficaBanner}
      <Suspense fallback={<StaffDashboardLoading />}>
        <StaffDashboardLoader
          memberId={member.id}
          roles={uiRoles}
          searchParams={calendarParams}
          showBookingsCalendar={showBookingsCalendar}
          showStaffLessons={showStaffLessons}
          showTeacherLessons={showTeacherLessons}
          showUnifiedCalendar={showUnifiedCalendar}
        />
      </Suspense>
    </div>
  );
}

function addDaysIso(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}
