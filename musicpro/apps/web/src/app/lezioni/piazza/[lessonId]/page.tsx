import { notFound, redirect } from "next/navigation";

import { getCurrentMemberWithRoles, getTeacherProfile } from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { PlaceLessonWorkspace } from "@/components/lezioni/place-lesson-workspace";
import { loadPlaceLessonPage } from "@/lib/lezioni/load-place-lesson-page";
import { createClient } from "@/lib/supabase/server";

interface PageProps {
  params: Promise<{ lessonId: string }>;
}

export default async function TeacherPlaceLessonPage({ params }: PageProps) {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member?.roles.includes(MemberRole.Docente)) {
    redirect("/lezioni");
  }

  const { lessonId } = await params;
  const data = await loadPlaceLessonPage(lessonId);
  if (!data) {
    notFound();
  }

  if (data.course.titularMemberId !== member.id) {
    redirect(`/admin/lezioni/piazza/${lessonId}`);
  }

  const profile = await getTeacherProfile(supabase, member.id);

  return (
    <PlaceLessonWorkspace
      lesson={data.lesson}
      course={data.course}
      rooms={data.rooms}
      actor={{
        memberId: member.id,
        isStaff: false,
        canReschedule: profile?.canReschedule ?? false,
      }}
      suggestions={data.suggestions}
      slotStepMinutes={data.slotStepMinutes}
      minDate={data.minDate}
      backHref="/lezioni/calendario"
      courseHref={`/lezioni/corsi/${data.course.id}`}
    />
  );
}