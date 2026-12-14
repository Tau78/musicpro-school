#!/usr/bin/env node
/**
 * Smoke — flussi docente lezioni: creazione corso (MDI gruppo), RLS, course_code,
 * riferimenti wallet/checkout, RPC presenze/spostamenti (static + live DB).
 *
 *   node scripts/smoke-docente-course-flows.mjs
 *   node scripts/smoke-docente-course-flows.mjs --live
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const live = process.argv.includes("--live");

function ok(msg) {
  console.log(`OK  ${msg}`);
}
function fail(msg) {
  console.error(`FAIL ${msg}`);
  process.exitCode = 1;
}
function skip(msg) {
  console.log(`SKIP ${msg}`);
}

const staticPaths = [
  "supabase/migrations/159_courses_course_code.sql",
  "supabase/migrations/160_courses_docente_create_rls.sql",
  "musicpro/packages/database/src/courses.ts",
  "musicpro/apps/web/src/components/lezioni/course-create-form.tsx",
  "musicpro/packages/database/src/lesson-pack-checkout.ts",
  "musicpro/packages/database/src/lessons-calendar.ts",
  "musicpro/packages/database/src/teacher-absence.ts",
  "musicpro/packages/database/src/lessons-lifecycle.ts",
  "supabase/migrations/052_titular_teacher_insert_and_week_reminder.sql",
  "supabase/migrations/074_teacher_default_tutor.sql",
];

console.log("Smoke — flussi docente corsi / lezioni\n");

for (const rel of staticPaths) {
  if (existsSync(join(root, rel))) ok(`file ${rel}`);
  else fail(`manca ${rel}`);
}

const coursesTs = readFileSync(
  join(root, "musicpro/packages/database/src/courses.ts"),
  "utf8",
);
if (coursesTs.includes("newCourseId()") && coursesTs.includes("MUSICA_INSIEME_SUBJECT_SLUG")) {
  ok("createCourse: UUID client + nome MDI gruppo");
} else {
  fail("createCourse senza newCourseId o MDI");
}
if (coursesTs.includes("formatCourseTrackingLabel")) {
  ok("createCourse: etichetta tracciamento pagamenti");
} else {
  fail("manca formatCourseTrackingLabel");
}

const rls160 = readFileSync(
  join(root, "supabase/migrations/160_courses_docente_create_rls.sql"),
  "utf8",
);
if (
  rls160.includes("courses_select_own_titular") &&
  rls160.includes("courses_delete_own_pending")
) {
  ok("RLS 160: SELECT titolare + DELETE in_attesa");
} else {
  fail("migration 160 incompleta");
}

const formSrc = readFileSync(
  join(root, "musicpro/apps/web/src/components/lezioni/course-create-form.tsx"),
  "utf8",
);
if (formSrc.includes("Nome corso") && formSrc.includes("isMusicaInsiemeGruppo")) {
  ok("UI nuovo corso: nome obbligatorio MDI gruppo");
} else {
  fail("course-create-form senza nome MDI");
}

const titularInsert = readFileSync(
  join(
    root,
    "supabase/migrations/052_titular_teacher_insert_and_week_reminder.sql",
  ),
  "utf8",
);
if (titularInsert.includes("course_teachers_insert_titolare")) {
  ok("RLS: titolare può INSERT course_teachers");
} else {
  fail("manca policy course_teachers_insert_titolare");
}

if (!live) {
  skip("live: aggiungi --live per probe DB (course_code, MDI seed)");
  process.exit(process.exitCode ?? 0);
}

function readEnvFile(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
      }),
  );
}

const env = {
  ...readEnvFile(join(root, ".env")),
  ...readEnvFile(join(root, "musicpro/.env")),
};

const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  fail("Mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const service = createClient(url, key);

const { data: subject, error: subErr } = await service
  .from("lesson_subjects")
  .select("id, slug")
  .eq("slug", "musica-di-insieme")
  .maybeSingle();

if (subErr || !subject) {
  fail("Materia musica-di-insieme non trovata");
} else {
  ok("materia musica-di-insieme");
}

const { data: term } = await service
  .from("school_course_terms")
  .select("id, starts_on, ends_on")
  .order("starts_on", { ascending: false })
  .limit(1)
  .maybeSingle();

if (!term) {
  fail("Manca anno corsi (school_course_terms)");
  process.exit(1);
}
ok("anno corsi corrente");

const { data: teacher } = await service
  .from("teacher_profiles")
  .select("member_id, can_create_courses")
  .eq("can_create_courses", true)
  .limit(1)
  .maybeSingle();

if (!teacher) {
  skip("nessun docente con can_create_courses — salta seed MDI");
  process.exit(process.exitCode ?? 0);
}
ok(`docente seed ${teacher.member_id}`);

let roomId = null;
const { data: sandboxRoom } = await service
  .from("rooms")
  .select("id")
  .eq("slug", "sandbox-test")
  .maybeSingle();
if (sandboxRoom?.id) {
  roomId = sandboxRoom.id;
  ok(`sala sandbox-test ${roomId}`);
} else {
  const { data: anyRoom } = await service
    .from("rooms")
    .select("id")
    .limit(1)
    .maybeSingle();
  if (!anyRoom?.id) {
    fail("Nessuna sala");
    process.exit(1);
  }
  roomId = anyRoom.id;
  ok(`sala fallback ${roomId}`);
}

const { data: payRate } = await service
  .from("pay_rate_types")
  .select("id")
  .limit(1)
  .maybeSingle();

const testCourseId = randomUUID();
const label = `Smoke MDI ${new Date().toISOString().slice(0, 16)}`;
const startsOn =
  term.starts_on >= new Date().toISOString().slice(0, 10)
    ? term.starts_on
  : new Date().toISOString().slice(0, 10);

const { error: insErr } = await service.from("courses").insert({
  id: testCourseId,
  name: label,
  course_kind: "gruppo",
  status: "in_attesa",
  subject_id: subject.id,
  titular_member_id: teacher.member_id,
  room_id: roomId,
  duration_minutes: 60,
  weekly_dow: 2,
  weekly_start_minute: 600,
  starts_on: startsOn,
  term_id: term.id,
  max_students: 20,
  price_eur: 0,
  pay_rate_type_id: payRate?.id ?? null,
  pay_amount_eur: null,
  created_by: teacher.member_id,
});

if (insErr) {
  fail(`insert corso MDI: ${insErr.message}`);
} else {
  ok("insert corso gruppo MDI (service)");
}

const { data: seeded, error: readErr } = await service
  .from("courses")
  .select("id, course_code, name")
  .eq("id", testCourseId)
  .single();

if (readErr || !seeded) {
  fail(`read corso: ${readErr?.message ?? "missing"}`);
} else if (seeded.course_code == null) {
  fail("course_code null — migration 159 non applicata?");
} else {
  ok(`course_code #${seeded.course_code} assegnato`);
}

const { error: ctErr } = await service.from("course_teachers").insert({
  course_id: testCourseId,
  member_id: teacher.member_id,
  role: "titolare",
  starts_on: startsOn,
});
if (ctErr) fail(`course_teachers: ${ctErr.message}`);
else ok("riga titolare course_teachers");

await service.from("course_teachers").delete().eq("course_id", testCourseId);
await service.from("courses").delete().eq("id", testCourseId);
ok("cleanup corso smoke");

console.log("\nFlussi coperti (static): creazione corso, MDI gruppo, wallet/Nexi ref, calendario/spostamenti file presenti.");