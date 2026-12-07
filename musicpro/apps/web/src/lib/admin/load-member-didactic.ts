import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getTeacherDefaultTutorId,
  getTeacherProfile,
  listLessonSubjects,
  listPayRateTypes,
  listTeacherPayRates,
  listTeacherSubjects,
  listTeacherTutorChoices,
} from "@musicpro/database";

export async function loadMemberDidacticData(
  supabase: SupabaseClient,
  memberId: string,
) {
  const [
    initialProfile,
    teacherSubjects,
    teacherRates,
    subjects,
    payRateTypes,
    tutorChoices,
    initialTutorId,
  ] = await Promise.all([
    getTeacherProfile(supabase, memberId),
    listTeacherSubjects(supabase, memberId),
    listTeacherPayRates(supabase, memberId),
    listLessonSubjects(supabase),
    listPayRateTypes(supabase),
    listTeacherTutorChoices(supabase),
    getTeacherDefaultTutorId(supabase, memberId),
  ]);

  return {
    initialProfile,
    initialSubjectIds: teacherSubjects.map((row) => row.subjectId),
    initialRates: teacherRates,
    subjects,
    payRateTypes,
    tutorChoices,
    initialTutorId,
  };
}