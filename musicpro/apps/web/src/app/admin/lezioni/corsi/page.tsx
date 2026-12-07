import Link from "next/link";
import { redirect } from "next/navigation";

import { expireDueHolds, listCourses, listIntentsForStaff } from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { CollapsibleSection } from "@/components/admin/collapsible-section";
import {
  AdminLessonsCodaPanel,
  loadAdminLessonsCodaData,
} from "@/components/lezioni/admin-lessons-coda-panel";
import { CourseCards } from "@/components/lezioni/course-cards";
import { EnrollmentLessonIntentsList } from "@/components/lezioni/enrollment-lesson-intents-list";
import { getAdminMember } from "@/lib/admin/current-member";
import { canManageMembers } from "@/lib/admin/roles";
import { listEnrollmentLessonOptions } from "@/lib/iscrizione/lesson-options";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLezioniCorsiPage() {
  const supabase = await createClient();
  const member = await getAdminMember();

  if (!member || !canManageMembers(member.roles)) {
    redirect(
      member?.roles.includes(MemberRole.Docente)
        ? "/lezioni/corsi"
        : "/admin/rimborsi",
    );
  }

  const expireResult = await expireDueHolds(supabase);

  let courses: Awaited<ReturnType<typeof listCourses>> = [];
  let codaData: Awaited<ReturnType<typeof loadAdminLessonsCodaData>> | null =
    null;
  let intents: Awaited<ReturnType<typeof listIntentsForStaff>> = [];
  let teachersByCourseId: Record<string, { memberId: string; label: string }[]> =
    {};
  let intentsError: string | null = null;

  try {
    const [courseRows, codaRows, intentRows] = await Promise.all([
      listCourses(supabase),
      loadAdminLessonsCodaData(member.id, member.roles),
      listIntentsForStaff(supabase),
    ]);
    courses = courseRows;
    codaData = codaRows;
    intents = intentRows;
    const { courses: enrollmentCourses } = await listEnrollmentLessonOptions();
    teachersByCourseId = Object.fromEntries(
      enrollmentCourses.map((c) => [c.id, c.teachers]),
    );
  } catch (err) {
    intentsError =
      err instanceof Error ? err.message : "Impossibile caricare i corsi.";
  }

  const richiesteCount = intents.length;
  const daFareCount = codaData?.daFareCount ?? 0;

  return (
    <div className="space-y-3">
      {!expireResult.success ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {expireResult.errorMessage ??
            "Impossibile liberare le sale scadute."}
        </p>
      ) : null}
      {expireResult.warnings?.length ? (
        <ul className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {expireResult.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      ) : null}
      {intentsError ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {intentsError}
        </p>
      ) : null}

      <CollapsibleSection
        id="corsi"
        title="Corsi"
        badge={courses.length}
        description="Corsi attivi e in attesa"
      >
        <div className="mb-3 flex flex-wrap justify-end gap-2">
          <Link
            href="/admin/lezioni/corsi/nuova-prova"
            className="inline-flex items-center justify-center rounded-lg border border-[var(--brand)] px-3 py-1.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5"
          >
            Nuova prova
          </Link>
          <Link
            href="/admin/lezioni/corsi/nuovo"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
          >
            Nuovo
          </Link>
        </div>
        <CourseCards courses={courses} hrefBase="/admin/lezioni/corsi" />
      </CollapsibleSection>

      <CollapsibleSection
        id="da-fare"
        title="Da fare"
        badge={daFareCount}
        description="Approvazioni, code e lezioni da piazzare"
      >
        {codaData ? (
          <AdminLessonsCodaPanel memberId={member.id} data={codaData} />
        ) : null}
      </CollapsibleSection>

      <CollapsibleSection
        id="richieste"
        title="Richieste iscrizione"
        badge={richiesteCount}
        description="Scelte corso in iscrizione associativa"
      >
        {intents.length === 0 ? (
          <p className="text-sm text-neutral-600">Nessuna richiesta.</p>
        ) : (
          <EnrollmentLessonIntentsList
            items={intents}
            mode="staff"
            actorMemberId={member.id}
            teachersByCourseId={teachersByCourseId}
          />
        )}
      </CollapsibleSection>
    </div>
  );
}