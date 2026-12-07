import { redirect } from "next/navigation";

import { listMembers } from "@musicpro/database";
import { MemberRole } from "@musicpro/shared";

import { ReimbursementsPanel } from "@/components/admin/reimbursements-panel";
import { getAdminMember } from "@/lib/admin/current-member";
import {
  canDeleteReimbursements,
  canManageReimbursements,
} from "@/lib/admin/roles";
import { createClient } from "@/lib/supabase/server";
import { getUiContext } from "@/lib/admin/ui-view.server";

export default async function DocumentiRimborsiPage() {
  const supabase = await createClient();
  const member = await getAdminMember();

  if (!member || !canManageReimbursements(member.roles)) {
    redirect("/admin/associati");
  }

  const ui = await getUiContext(member.roles);
  const members = await listMembers(supabase);
  const currentYear = new Date().getFullYear();
  const isDocenteOnly =
    ui.roles.includes(MemberRole.Docente) &&
    !ui.roles.includes(MemberRole.Admin);

  return (
    <div>
      <h2 className="text-xl font-semibold text-[var(--brand)] sm:text-2xl">
        Rimborsi
      </h2>
      <p className="mt-1 text-sm text-neutral-600">
        Gestione notule spese e ricevute cartacee.
      </p>

      <div className="mt-4">
        <ReimbursementsPanel
          initialYear={currentYear}
          members={members}
          canDelete={canDeleteReimbursements(ui.roles)}
          isDocenteOnly={isDocenteOnly}
        />
      </div>
    </div>
  );
}