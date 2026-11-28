import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getCurrentMemberWithRoles } from "@musicpro/database";
import { APP_NAME, MemberRole } from "@musicpro/shared";

import { HeaderSettingsActions } from "@/components/dashboard/header-settings-actions";
import { UiRoleSwitchSlot } from "@/components/dashboard/ui-role-switch-slot";
import { LessonsSandboxBanner } from "@/components/lezioni/lessons-sandbox-banner";
import { TeacherTabBar } from "@/components/lezioni/teacher-tab-bar";
import { BlurActiveOnNavigate } from "@/components/navigation/blur-active-on-navigate";
import { isLessonsModuleEnabled } from "@/lib/lessons-module";
import { canManageMembers } from "@/lib/admin/roles";
import { landingPath } from "@/lib/admin/ui-view";
import { getUiContext } from "@/lib/admin/ui-view.server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LezioniLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const member = await getCurrentMemberWithRoles(supabase);

  if (!isLessonsModuleEnabled()) {
    redirect("/dashboard?info=lessons_sandbox");
  }

  if (!member) {
    redirect("/login?error=member_not_linked&redirect=/lezioni");
  }

  const ui = await getUiContext(member.roles);
  const dest = ui.view ? landingPath(ui.view, "/lezioni") : null;
  if (dest) redirect(dest);

  const isDocente = ui.roles.includes(MemberRole.Docente);
  const isStaff = canManageMembers(ui.roles);

  if (!isDocente && !isStaff) {
    redirect("/dashboard?error=unauthorized");
  }

  if (isStaff && !isDocente) {
    redirect("/admin/lezioni");
  }

  return (
    <div className="min-h-screen min-w-0 max-w-full overflow-x-clip bg-[var(--background)] pb-[calc(4.25rem+max(0.625rem,env(safe-area-inset-bottom,0.625rem)))] md:pb-0">
      <BlurActiveOnNavigate />
      <header className="bg-[var(--brand)] text-white">
        <div className="mx-auto flex w-full min-w-0 max-w-6xl items-center gap-2 px-4 py-4 sm:gap-3 sm:px-6">
          <div className="min-w-0 flex-1 md:max-w-[26rem] md:flex-none">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--brand-accent)]">
              {APP_NAME}
            </p>
            <h1 className="truncate text-xl font-semibold">Lezioni</h1>
            <Suspense fallback={null}>
              <UiRoleSwitchSlot tone="onBrand" />
            </Suspense>
          </div>
          <TeacherTabBar placement="inline" />
          <div className="shrink-0">
            <HeaderSettingsActions variant="onBrand" />
          </div>
        </div>
      </header>

      <main className="mx-auto min-w-0 max-w-6xl px-4 py-4 sm:px-6">
        <div className="space-y-5 sm:space-y-6">
          <LessonsSandboxBanner />
          <div className="min-w-0">{children}</div>
        </div>
      </main>
    </div>
  );
}
