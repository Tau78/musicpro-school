import { notFound, redirect } from "next/navigation";

import { MemberRole } from "@musicpro/shared";

import { PlaceLessonWorkspace } from "@/components/lezioni/place-lesson-workspace";
import { getAdminMember } from "@/lib/admin/current-member";
import { canManageMembers } from "@/lib/admin/roles";
import { loadPlaceLessonPage } from "@/lib/lezioni/load-place-lesson-page";

interface PageProps {
  params: Promise<{ lessonId: string }>;
}

export default async function AdminPlaceLessonPage({ params }: PageProps) {
  const member = await getAdminMember();
  if (!member || !canManageMembers(member.roles)) {
    redirect(
      member?.roles.includes(MemberRole.Docente)
        ? `/lezioni/piazza/${(await params).lessonId}`
        : "/admin/rimborsi",
    );
  }

  const { lessonId } = await params;
  const data = await loadPlaceLessonPage(lessonId);
  if (!data) {
    notFound();
  }

  return (
    <PlaceLessonWorkspace
      lesson={data.lesson}
      course={data.course}
      rooms={data.rooms}
      actor={{
        memberId: member.id,
        isStaff: true,
        canReschedule: false,
      }}
      suggestions={data.suggestions}
      slotStepMinutes={data.slotStepMinutes}
      minDate={data.minDate}
      backHref="/admin/lezioni/oggi"
      courseHref={`/admin/lezioni/corsi/${data.course.id}`}
    />
  );
}