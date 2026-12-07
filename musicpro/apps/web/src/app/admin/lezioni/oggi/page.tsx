import { redirect } from "next/navigation";

import {
  getTeacherProfile,
  listLessonsInRange,
  listLessonsOnDate,
  listMemberLabelsWithRole,
  listRoomsForLessons,
  todayInRome,
} from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { LessonsOggi } from "@/components/lezioni/lessons-oggi";
import { TeacherAbsentActions } from "@/components/lezioni/teacher-absent-actions";
import { UnplacedLessonsBlock } from "@/components/lezioni/unplaced-lessons-block";
import { getAdminMember } from "@/lib/admin/current-member";
import { canManageMembers } from "@/lib/admin/roles";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLezioniOggiPage() {
  const supabase = await createClient();
  const member = await getAdminMember();

  if (!member || !canManageMembers(member.roles)) {
    redirect(
      member?.roles.includes(MemberRole.Docente)
        ? "/lezioni/oggi"
        : "/admin/rimborsi",
    );
  }

  const today = todayInRome();
  const [lessons, arrearsRange, teachers, rooms, teacherProfile] =
    await Promise.all([
      listLessonsOnDate(supabase, today, {
        includePendingHold: true,
      }),
      listLessonsInRange(supabase, {
        from: addRomeDays(today, -14),
        to: today,
      }),
      listMemberLabelsWithRole(supabase, MemberRole.Docente),
      listRoomsForLessons(supabase),
      member.roles.includes(MemberRole.Docente)
        ? getTeacherProfile(supabase, member.id)
        : Promise.resolve(null),
    ]);
  const arrears = arrearsRange.filter(
    (lesson) =>
      !lesson.hasAttendance &&
      !lesson.id.startsWith("hold:") &&
      lesson.courseStatus !== "in_attesa",
  );

  return (
    <div className="space-y-6">
      <LessonsOggi
        lessons={lessons}
        arrears={arrears}
        courseDetailBasePath="/admin/lezioni/corsi"
        calendarHref="/admin/prenotazioni/calendario"
        actorMemberId={member.id}
        isStaff
      />

      <UnplacedLessonsBlock
        actor={{
          memberId: member.id,
          isStaff: true,
          canReschedule: teacherProfile?.canReschedule ?? false,
        }}
        rooms={rooms.map((room) => ({ id: room.id, name: room.name }))}
        courseDetailBaseHref="/admin/lezioni/corsi"
        placeLessonHrefBase="/admin/lezioni/piazza"
      />

      <TeacherAbsentActions
        actorMemberId={member.id}
        isStaff
        teachers={teachers}
      />
    </div>
  );
}

function addRomeDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}
