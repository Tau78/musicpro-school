import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  getCurrentMemberWithRoles,
  listMyOpenLessonFees,
  todayInRome,
} from "@musicpro/database";

import { AssociatePageShell } from "@/components/associate/associate-page-shell";
import { LessonFeeDetailPanel } from "@/components/associate/lesson-fee-detail-panel";
import { HeaderSettingsActions } from "@/components/dashboard/header-settings-actions";
import { LessonsUnavailableNotice } from "@/components/lezioni/lessons-unavailable-notice";
import { canAccessAdmin } from "@/lib/admin/roles";
import { redirectForUiView } from "@/lib/admin/ui-view.server";
import { isLessonsModuleEnabled } from "@/lib/lessons-module";
import { createClient } from "@/lib/supabase/server";

interface PageProps {
  params: Promise<{ feeId: string }>;
}

export default async function DashboardRetteFeePage({ params }: PageProps) {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!member) {
    redirect("/login?error=member_not_linked");
  }

  const ui = await redirectForUiView(member.roles, "/dashboard/rette");
  const { feeId } = await params;
  const lessonsEnabled = isLessonsModuleEnabled();

  if (!lessonsEnabled) {
    const inAdminShell = canAccessAdmin(ui.roles);
    const body = (
      <div className="space-y-5">
        <LessonsUnavailableNotice />
      </div>
    );
    if (inAdminShell) return body;
    return (
      <AssociatePageShell actions={<HeaderSettingsActions />}>{body}</AssociatePageShell>
    );
  }

  const fees = await listMyOpenLessonFees(supabase, member.id);
  const fee = fees.find((row) => row.id === feeId.trim());
  if (!fee) {
    notFound();
  }

  const today = todayInRome();
  const overdue = fee.dueOn < today;
  const inAdminShell = canAccessAdmin(ui.roles);

  const content = (
    <div className={`space-y-5 ${inAdminShell ? "mx-auto max-w-3xl" : ""}`}>
      <div>
        <Link
          href="/dashboard/rette"
          className="text-sm font-medium text-[var(--brand)] hover:underline"
        >
          ← Le mie rette
        </Link>
        <h1 className="font-display mt-3 text-2xl font-semibold tracking-tight text-[var(--brand)] sm:text-3xl">
          Pagamento
        </h1>
        <p className="mt-1 text-sm text-neutral-600">
          Carta online o bonifico bancario
        </p>
      </div>
      <LessonFeeDetailPanel fee={fee} overdue={overdue} />
    </div>
  );

  if (inAdminShell) {
    return content;
  }

  return (
    <AssociatePageShell actions={<HeaderSettingsActions />}>
      {content}
    </AssociatePageShell>
  );
}