import type { SupabaseClient } from "@supabase/supabase-js";

import { formatCourseTrackingLabel } from "./courses";

import type { Database } from "./types/database";

const OPEN_PACK_FEE_STATUSES = ["aperta", "parziale"] as const;

type PackClient = SupabaseClient<Database>;

export type PrepaidPackCheckoutTarget = {
  enrollmentId: string;
  memberId: string;
  courseId: string;
  courseName: string;
  balance: number;
};

export type RequestLessonPackCheckoutUrlOptions = {
  apiBaseUrl?: string;
  accessToken?: string;
  allowPrepaid?: boolean;
};

export async function listPrepaidPackCheckoutTargets(
  client: PackClient,
): Promise<PrepaidPackCheckoutTarget[]> {
  const { data: enrollments, error: enrollError } = await client
    .from("course_enrollments")
    .select("id, course_id, member_id")
    .is("left_at", null);
  if (enrollError || !enrollments?.length) return [];

  const enrollmentIds = enrollments.map((row) => row.id);
  const courseIds = [...new Set(enrollments.map((row) => row.course_id))];

  const [coursesRes, feesRes, ledgerRes] = await Promise.all([
    client
      .from("courses")
      .select("id, name, course_code, is_trial, price_eur, status")
      .in("id", courseIds),
    client
      .from("lesson_fees")
      .select("course_enrollment_id, kind, status")
      .in("course_enrollment_id", enrollmentIds)
      .eq("kind", "pack")
      .in("status", [...OPEN_PACK_FEE_STATUSES]),
    client
      .from("lesson_credit_ledger")
      .select("course_enrollment_id, delta")
      .in("course_enrollment_id", enrollmentIds),
  ]);

  if (coursesRes.error || feesRes.error || ledgerRes.error) return [];

  const courseById = new Map((coursesRes.data ?? []).map((row) => [row.id, row]));
  const openPackEnrollmentIds = new Set(
    (feesRes.data ?? [])
      .map((row) => row.course_enrollment_id)
      .filter(Boolean) as string[],
  );

  const balanceByEnrollment = new Map<string, number>();
  for (const row of ledgerRes.data ?? []) {
    const key = row.course_enrollment_id;
    balanceByEnrollment.set(
      key,
      (balanceByEnrollment.get(key) ?? 0) + (row.delta ?? 0),
    );
  }

  const out: PrepaidPackCheckoutTarget[] = [];
  for (const enrollment of enrollments) {
    const course = courseById.get(enrollment.course_id);
    if (!course || course.is_trial || course.status !== "attivo") continue;
    const price = Number(course.price_eur ?? 0);
    if (!Number.isFinite(price) || price <= 0) continue;
    const balance = balanceByEnrollment.get(enrollment.id) ?? 0;
    if (balance <= 0) continue;
    if (openPackEnrollmentIds.has(enrollment.id)) continue;

    out.push({
      enrollmentId: enrollment.id,
      memberId: enrollment.member_id,
      courseId: enrollment.course_id,
      courseName: formatCourseTrackingLabel(
        course.name ?? "",
        course.course_code,
      ),
      balance,
    });
  }

  return out;
}

export async function requestLessonPackCheckoutUrl(
  enrollmentId: string,
  options?: RequestLessonPackCheckoutUrlOptions,
): Promise<{ success: boolean; url?: string; message?: string }> {
  const id = enrollmentId.trim();
  if (!id) {
    return { success: false, message: "Iscrizione mancante." };
  }

  const apiBase = options?.apiBaseUrl?.replace(/\/$/, "") ?? "";
  const url = apiBase
    ? `${apiBase}/api/lezioni/checkout`
    : "/api/lezioni/checkout";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const resp = await fetch(url, {
    method: "POST",
    credentials: apiBase ? "omit" : "same-origin",
    headers,
    body: JSON.stringify({
      enrollmentId: id,
      allowPrepaid: options?.allowPrepaid === true,
    }),
  });

  const data = (await resp.json()) as {
    success?: boolean;
    url?: string;
    message?: string;
  };

  if (!resp.ok || !data.url) {
    return {
      success: false,
      message: data.message ?? "Impossibile avviare il pagamento.",
    };
  }

  return { success: true, url: data.url };
}