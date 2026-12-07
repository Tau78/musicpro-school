import {
  getCourse,
  getLessonById,
  getLessonSchoolSettings,
  listRoomsForLessons,
  suggestPlaceLessonAlternatives,
  todayInRome,
  type CourseDetail,
  type Lesson,
  type PlaceLessonSuggestion,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/server";

export type PlaceLessonPageData = {
  lesson: Lesson;
  course: CourseDetail;
  rooms: { id: string; name: string }[];
  suggestions: PlaceLessonSuggestion[];
  slotStepMinutes: number;
  minDate?: string;
};

export async function loadPlaceLessonPage(
  lessonId: string,
): Promise<PlaceLessonPageData | null> {
  const supabase = await createClient();
  const lesson = await getLessonById(supabase, lessonId);
  if (
    !lesson ||
    lesson.cancelledAt ||
    (lesson.placement !== "da_piazzare" &&
      lesson.placement !== "da_recuperare")
  ) {
    return null;
  }

  const course = await getCourse(supabase, lesson.courseId);
  if (!course || course.status !== "attivo") {
    return null;
  }

  const [rooms, settings, suggestions] = await Promise.all([
    listRoomsForLessons(supabase),
    getLessonSchoolSettings(supabase),
    suggestPlaceLessonAlternatives(supabase, lessonId),
  ]);

  const today = todayInRome();
  return {
    lesson,
    course,
    rooms: rooms.map((room) => ({ id: room.id, name: room.name })),
    suggestions,
    slotStepMinutes: settings?.slotGranularityMinutes ?? 15,
    minDate:
      lesson.placement === "da_recuperare" ? today : undefined,
  };
}