import Link from "next/link";
import { redirect } from "next/navigation";

import { MemberRole } from "@musicpro/shared";

import { GiftOrdersAdmin } from "@/components/admin/gift-orders-admin";
import { getAdminMember } from "@/lib/admin/current-member";
import { canManageMembers } from "@/lib/admin/roles";

export const dynamic = "force-dynamic";

export default async function AdminScuolaPacchettiRegaloPage() {
  const member = await getAdminMember();

  if (!member || !canManageMembers(member.roles)) {
    redirect(
      member?.roles.includes(MemberRole.Docente) ? "/lezioni" : "/admin/rimborsi",
    );
  }

  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-neutral-900">
          Pacchetti regalo musica
        </h1>
        <Link
          href="/admin/lezioni/corsi"
          className="text-sm text-[var(--brand)] underline"
        >
          Lezioni
        </Link>
      </div>
      <p className="text-sm text-neutral-600">
        Ordini pagati della campagna regalo: consegna, invii email e ricevute collegate.
      </p>
      <GiftOrdersAdmin />
    </div>
  );
}