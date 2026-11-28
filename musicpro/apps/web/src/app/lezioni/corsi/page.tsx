import Link from "next/link";
import { redirect } from "next/navigation";

import {
  expireDueHolds,
  getCurrentMemberWithRoles,
  getTeacherProfile,
  listCoordinatedCourses,
  listCourses,
} from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { CourseCards } from "@/components/lezioni/course-cards";
import { createClient } from "@/lib/supabase/server";

export default async function LezioniCorsiPage() {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member?.roles.includes(MemberRole.Docente)) {
    redirect("/lezioni");
  }

  await expireDueHolds(supabase);

  const [courses, coordinated, profile] = await Promise.all([
    listCourses(supabase, { titularMemberId: member.id }),
    listCoordinatedCourses(supabase, member.id),
    getTeacherProfile(supabase, member.id),
  ]);

  const canCreate = profile?.canCreateCourses ?? false;

  return (
    <div>
      <div className="mb-4 flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
        <Link
          href="/lezioni/richieste"
          className="text-sm font-medium text-[var(--brand)]"
        >
          Richieste
        </Link>
        {canCreate ? (
          <>
            <Link
              href="/lezioni/corsi/nuova-prova"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5"
            >
              Nuova prova
            </Link>
            <Link
              href="/lezioni/corsi/nuovo"
              className="inline-flex items-center justify-center rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
            >
              Nuovo
            </Link>
          </>
        ) : null}
      </div>

      <CourseCards courses={courses} hrefBase="/lezioni/corsi" />

      {coordinated.length > 0 ? (
        <section className="mt-8 space-y-4">
          <h3 className="text-lg font-semibold text-[var(--brand)]">
            Che coordino
          </h3>
          <CourseCards
            courses={coordinated}
            hrefBase="/lezioni/corsi"
            badge="Coordino"
          />
        </section>
      ) : null}
    </div>
  );
}
