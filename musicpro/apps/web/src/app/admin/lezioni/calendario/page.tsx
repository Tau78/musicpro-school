import { redirect } from "next/navigation";

import { MemberRole } from "@musicpro/shared";

import { getAdminMember } from "@/lib/admin/current-member";
import { canManageMembers } from "@/lib/admin/roles";

interface PageProps {
  searchParams: Promise<{
    view?: string;
    date?: string;
    docente?: string;
    sala?: string;
    ambito?: string;
    hl?: string;
  }>;
}

/** Calendario settimanale staff: stesso componente della tab Calendario in basso. */
export default async function AdminLezioniCalendarioPage({
  searchParams,
}: PageProps) {
  const member = await getAdminMember();

  if (!member || !canManageMembers(member.roles)) {
    redirect(
      member?.roles.includes(MemberRole.Docente)
        ? "/lezioni/calendario"
        : "/admin/rimborsi",
    );
  }

  const params = await searchParams;
  const qs = new URLSearchParams();
  if (params.view) qs.set("view", params.view);
  if (params.date) qs.set("date", params.date);
  if (params.sala) qs.set("sala", params.sala);
  if (params.hl) qs.set("hl", params.hl);

  const tail = qs.toString();
  redirect(
    `/admin/prenotazioni/calendario${tail ? `?${tail}` : ""}`,
  );
}