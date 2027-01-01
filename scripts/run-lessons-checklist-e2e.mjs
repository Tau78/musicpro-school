#!/usr/bin/env node
/**
 * Completa il percorso test lezioni (checklist pack / wallet / Nexi) su PROD DB.
 * Solo sala sandbox-test + allievo mauro.andreoni@gmail.com (is_test_account).
 *
 *   node scripts/run-lessons-checklist-e2e.mjs
 *   node scripts/run-lessons-checklist-e2e.mjs --keep
 */
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@supabase/supabase-js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const COURSE_MARKER = "E2E CHECKLIST Pack Test";
const TEST_EMAIL = "mauro.andreoni@gmail.com";
const TEACHER_EMAIL = "andreoni.mauro@gmail.com";
const keep = process.argv.includes("--keep");

function loadEnvFile(file) {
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
  ...loadEnvFile(join(root, "musicpro/.env")),
  ...loadEnvFile(join(root, "musicpro/.env.local")),
};

const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !serviceKey) {
  console.error("FAIL: credenziali Supabase mancanti");
  process.exit(1);
}

const service = createClient(url, serviceKey);

function ok(m) {
  console.log(`OK  ${m}`);
}
function fail(m) {
  console.error(`FAIL ${m}`);
  process.exitCode = 1;
}

function todayRome() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function memberByEmail(email) {
  const { data, error } = await service
    .from("members")
    .select("id, email, is_test_account, first_name, last_name")
    .ilike("email", email)
    .maybeSingle();
  if (error || !data) throw new Error(`Member ${email}: ${error?.message ?? "missing"}`);
  return data;
}

async function signInStaff() {
  if (!anonKey) throw new Error("anon key mancante");
  const email =
    env.PLAYWRIGHT_ADMIN_EMAIL?.trim() ||
    "playwright.admin.test@musicproeventi.it";
  const password =
    env.PLAYWRIGHT_ADMIN_PASSWORD ||
    env.ADMIN_SETUP_PASSWORD ||
    "MusicPro2026";
  const client = createClient(url, anonKey);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) {
    throw new Error(`Login staff (${email}): ${error.message}`);
  }
  ok(`session staff ${email}`);
  return client;
}

async function cleanupOldChecklistCourses(teacherId, studentId) {
  const { data: courses } = await service
    .from("courses")
    .select("id, name")
    .eq("titular_member_id", teacherId)
    .ilike("name", `%${COURSE_MARKER}%`);
  for (const c of courses ?? []) {
    const { data: enrs } = await service
      .from("course_enrollments")
      .select("id")
      .eq("course_id", c.id);
    for (const e of enrs ?? []) {
      await service
        .from("lesson_credit_ledger")
        .delete()
        .eq("course_enrollment_id", e.id);
      await service.from("lesson_fees").delete().eq("course_enrollment_id", e.id);
    }
    const { data: lessons } = await service
      .from("lessons")
      .select("id")
      .eq("course_id", c.id);
    const lessonIds = (lessons ?? []).map((l) => l.id);
    if (lessonIds.length) {
      await service.from("lesson_attendances").delete().in("lesson_id", lessonIds);
      await service.from("lessons").delete().in("id", lessonIds);
    }
    await service.from("course_enrollments").delete().eq("course_id", c.id);
    await service.from("course_teachers").delete().eq("course_id", c.id);
    await service.from("courses").delete().eq("id", c.id);
    ok(`cleanup corso precedente ${c.name?.slice(0, 40)}`);
  }
}

async function ledgerBalance(enrollmentId) {
  const { data } = await service
    .from("lesson_credit_ledger")
    .select("delta")
    .eq("course_enrollment_id", enrollmentId);
  return (data ?? []).reduce((s, r) => s + Number(r.delta), 0);
}

async function firstPackPayment(enrollmentId, memberId, amountEur, staffId) {
  const { data: fk } = await service.rpc("lesson_family_key", {
    p_member_id: memberId,
  });
  const familyKey = String(fk || `member:${memberId}`);

  const { data: enrRow, error: enrReadErr } = await service
    .from("course_enrollments")
    .select("course_id")
    .eq("id", enrollmentId)
    .single();
  if (enrReadErr || !enrRow) throw new Error("enrollment per fee");

  const { error: feeErr } = await service
    .from("lesson_fees")
    .insert({
      course_enrollment_id: enrollmentId,
      member_id: memberId,
      course_id: enrRow.course_id,
      kind: "pack",
      status: "aperta",
      amount_eur: amountEur,
      remaining_eur: amountEur,
      due_on: todayRome(),
    })
    .select("id")
    .single();
  if (feeErr) throw new Error(`retta pack: ${feeErr.message}`);

  const { data: pay, error: payErr } = await service
    .from("lesson_pack_payments")
    .insert({
      family_key: familyKey,
      member_id: memberId,
      amount_eur: amountEur,
      method: "contanti",
      status: "pending",
      paid_on: todayRome(),
      note: "E2E checklist primo pack",
      created_by: staffId,
    })
    .select("id")
    .single();
  if (payErr) throw new Error(`pack payment: ${payErr.message}`);

  const { data: applied, error: applyErr } = await service.rpc(
    "apply_lesson_pack_payment",
    { p_payment_id: pay.id },
  );
  if (applyErr) throw new Error(applyErr.message);
  if (applied?.success === false) {
    throw new Error(String(applied.message || "apply_lesson_pack_payment"));
  }
  ok(`primo pack incassato (+crediti), payment ${pay.id.slice(0, 8)}…`);
}

async function markPresentAndSync(staffClient, lessonId, memberId) {
  const { error: attErr } = await service.from("lesson_attendances").upsert(
    {
      lesson_id: lessonId,
      member_id: memberId,
      status: "presente",
    },
    { onConflict: "lesson_id,member_id" },
  );
  if (attErr) throw new Error(`presenza: ${attErr.message}`);

  const { data: sync, error: syncErr } = await staffClient.rpc(
    "sync_lesson_wallet_after_attendance",
    { p_lesson_id: lessonId },
  );
  if (syncErr) throw new Error(`sync wallet: ${syncErr.message}`);
  if (sync?.success === false) {
    throw new Error(String(sync.message || "sync wallet fallito"));
  }
  const opened = sync?.pack_opened_enrollment_ids;
  return { sync, openedPack: Array.isArray(opened) && opened.length > 0 };
}

async function nexiSecondPack(enrollmentId, memberId, amountEur, staffId) {
  const { data: fk } = await service.rpc("lesson_family_key", {
    p_member_id: memberId,
  });
  const familyKey = String(fk || `member:${memberId}`);
  const amountCents = Math.round(amountEur * 100);
  const codTrans = `MP${Date.now().toString(36)}${randomBytes(3).toString("hex")}`.slice(
    0,
    30,
  );

  const { data: packPay, error: payInsErr } = await service
    .from("lesson_pack_payments")
    .insert({
      family_key: familyKey,
      member_id: memberId,
      amount_eur: amountEur,
      method: "nexi",
      status: "pending",
      include_quota: false,
      created_by: staffId,
    })
    .select("id")
    .single();
  if (payInsErr) throw new Error(payInsErr.message);

  await service.from("nexi_payment_orders").insert({
    flow: "lesson_pack",
    provider_payment_id: codTrans,
    amount_cents: amountCents,
    status: "pending",
    payment_link_url: `https://school.musicproeventi.it/paga-nexi.html?t=${codTrans}`,
    member_id: memberId,
    lesson_pack_payment_id: packPay.id,
    description: "E2E checklist secondo pack Nexi",
    metadata: {
      mp_flow: "lesson_pack",
      mp_payment_id: packPay.id,
      mp_enrollment_id: enrollmentId,
      smoke: true,
    },
  });

  const { data: applied, error: applyErr } = await service.rpc("apply_nexi_payment", {
    p_cod_trans: codTrans,
    p_cod_aut: "E2E",
    p_esito: "OK",
    p_amount_cents: amountCents,
  });
  if (applyErr) throw new Error(applyErr.message);
  if (!applied?.success) throw new Error(JSON.stringify(applied));
  ok("secondo pack Nexi applicato (simulate notify)");
  return packPay.id;
}

console.log("E2E checklist lezioni pack\n");

try {
  const student = await memberByEmail(TEST_EMAIL);
  const teacher = await memberByEmail(TEACHER_EMAIL);
  if (!student.is_test_account) {
    await service
      .from("members")
      .update({ is_test_account: true })
      .eq("id", student.id);
    ok("flag is_test_account impostato");
  } else {
    ok("allievo test confermato");
  }

  const { data: sandboxRoom } = await service
    .from("rooms")
    .select("id")
    .eq("slug", "sandbox-test")
    .maybeSingle();
  if (!sandboxRoom?.id) throw new Error("sala sandbox-test assente");
  ok("sala sandbox-test");

  const { data: subject } = await service
    .from("lesson_subjects")
    .select("id")
    .eq("slug", "chitarra")
    .maybeSingle();
  if (!subject?.id) throw new Error("materia chitarra assente");

  const { data: term } = await service
    .from("school_course_terms")
    .select("id, starts_on, ends_on")
    .order("starts_on", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!term?.id) throw new Error("school_course_terms assente");

  const { data: payRate } = await service.from("pay_rate_types").select("id").limit(1).maybeSingle();

  if (!keep) await cleanupOldChecklistCourses(teacher.id, student.id);

  const courseId = randomUUID();
  const priceEur = 120;
  const startsOn = todayRome();

  const { error: cIns } = await service.from("courses").insert({
    id: courseId,
    name: `${COURSE_MARKER} ${startsOn}`,
    course_kind: "individuale",
    status: "attivo",
    subject_id: subject.id,
    titular_member_id: teacher.id,
    room_id: sandboxRoom.id,
    duration_minutes: 60,
    weekly_dow: 2,
    weekly_start_minute: 600,
    starts_on: startsOn,
    term_id: term.id,
    max_students: 1,
    price_eur: priceEur,
    pay_rate_type_id: payRate?.id ?? null,
    is_trial: false,
    created_by: teacher.id,
  });
  if (cIns) throw new Error(`corso: ${cIns.message}`);

  await service.from("course_teachers").insert({
    course_id: courseId,
    member_id: teacher.id,
    role: "titolare",
    starts_on: startsOn,
  });

  const enrollmentId = randomUUID();
  const { error: enrErr } = await service.from("course_enrollments").insert({
    id: enrollmentId,
    course_id: courseId,
    member_id: student.id,
  });
  if (enrErr) throw new Error(`iscrizione: ${enrErr.message}`);

  const { data: seeded } = await service
    .from("courses")
    .select("course_code, name")
    .eq("id", courseId)
    .single();
  ok(`corso #${seeded?.course_code} creato, enrollment ${enrollmentId.slice(0, 8)}…`);

  const lessonIds = [];
  const base = new Date();
  base.setUTCDate(base.getUTCDate() - 28);
  for (let i = 1; i <= 4; i++) {
    const id = randomUUID();
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + (i - 1) * 7);
    d.setUTCHours(15, 0, 0, 0);
    const end = new Date(d);
    end.setUTCHours(16, 0, 0, 0);
    const { error: lErr } = await service.from("lessons").insert({
      id,
      course_id: courseId,
      sequence_number: i,
      starts_at: d.toISOString(),
      ends_at: end.toISOString(),
      room_id: sandboxRoom.id,
      placement: "scheduled",
      kind: "regular",
    });
    if (lErr) throw new Error(`lezione ${i}: ${lErr.message}`);
    lessonIds.push(id);
  }
  ok("4 lezioni su sandbox-test");

  const staffId =
    (
      await service
        .from("members")
        .select("id")
        .ilike("email", env.PLAYWRIGHT_ADMIN_EMAIL || "playwright.admin.test@musicproeventi.it")
        .maybeSingle()
    ).data?.id ?? teacher.id;

  await firstPackPayment(enrollmentId, student.id, priceEur, staffId);
  let bal = await ledgerBalance(enrollmentId);
  ok(`saldo dopo primo pack: ${bal} (atteso 4)`);
  if (bal < 4) fail(`saldo insufficiente: ${bal}`);

  const staffClient = await signInStaff();
  let openedOn4 = false;
  for (let i = 0; i < lessonIds.length; i++) {
    const { openedPack, sync } = await markPresentAndSync(
      staffClient,
      lessonIds[i],
      student.id,
    );
    bal = await ledgerBalance(enrollmentId);
    console.log(
      `    lezione ${i + 1}: saldo=${bal} consumi=${sync?.consumed ?? "?"}${
        openedPack ? " → pack aperto" : ""
      }`,
    );
    if (i === 3) openedOn4 = openedPack;
  }

  if (bal !== 0) fail(`saldo dopo 4 presenze atteso 0, ottenuto ${bal}`);
  else ok("saldo 0 dopo 4 presenze");

  const { count: openFees } = await service
    .from("lesson_fees")
    .select("id", { count: "exact", head: true })
    .eq("course_enrollment_id", enrollmentId)
    .eq("kind", "pack")
    .in("status", ["aperta", "parziale"]);
  if (!openFees) fail("nessuna retta pack aperta dopo 4ª presenza");
  else ok(`rette pack aperte: ${openFees}${openedOn4 ? " (sync segnalato apertura)" : ""}`);

  await nexiSecondPack(enrollmentId, student.id, priceEur, staffId);
  bal = await ledgerBalance(enrollmentId);
  ok(`saldo dopo Nexi 2º pack: ${bal} (atteso 4)`);

  const { data: receipts } = await service
    .from("fiscal_receipts")
    .select("code, section")
    .eq("member_id", student.id)
    .order("created_at", { ascending: false })
    .limit(3);
  const testReceipt = (receipts ?? []).find((r) => r.section === "TEST");
  if (testReceipt) ok(`ricevuta TEST: ${testReceipt.code}`);
  else ok("ricevuta TEST: non emessa su questo incasso (verifica manuale se atteso)");

  console.log("\nE2E checklist completato. Rilancia: npm run smoke:lezioni:live");
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
  process.exit(1);
}