import { NextResponse } from "next/server";

import { getCurrentMemberWithRoles } from "@musicpro/database";

import { isFrontDesk } from "@/lib/admin/roles";
import {
  sendCourseEnrollmentPromo,
  type CourseStudentQuotaSettlement,
} from "@/lib/iscrizione/enrollment-service";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Body = {
  memberId?: string;
  courseId?: string;
  courseName?: string;
  quotaSettlement?: CourseStudentQuotaSettlement;
  quotaPaidAt?: string;
};

function parseSettlement(
  value: string | undefined,
): CourseStudentQuotaSettlement | null {
  const v = String(value || "").trim().toLowerCase();
  if (v === "online" || v === "cash" || v === "bonifico") return v;
  return null;
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json(
      { success: false, message: "Body JSON non valido." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Non autenticato." },
      { status: 401 },
    );
  }

  const actor = await getCurrentMemberWithRoles(supabase);
  if (!actor || !isFrontDesk(actor.roles)) {
    return NextResponse.json(
      { success: false, message: "Non autorizzato." },
      { status: 403 },
    );
  }

  const quotaSettlement = parseSettlement(body.quotaSettlement) ?? "online";
  const result = await sendCourseEnrollmentPromo({
    memberId: body.memberId || "",
    courseId: body.courseId || "",
    courseName: body.courseName || "",
    quotaSettlement,
    quotaPaidAt: body.quotaPaidAt,
  });

  if (!result.success) {
    return NextResponse.json(
      { success: false, message: result.message || "Invio fallito." },
      { status: 400 },
    );
  }

  return NextResponse.json({
    success: true,
    link: result.link,
    emailSent: result.emailSent,
    emailError: result.emailError || null,
    quotaReceiptIssued: result.quotaReceiptIssued ?? false,
  });
}