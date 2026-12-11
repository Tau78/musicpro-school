import { redirect } from "next/navigation";

import { BookingsAdminPanel } from "@/components/admin/bookings-admin-panel";
import { parsePrenotazioniLista } from "@/lib/admin/prenotazioni-nav";
import { getAdminMember } from "@/lib/admin/current-member";
import { canManageBookings } from "@/lib/admin/roles";

interface PageProps {
  searchParams: Promise<{ lista?: string }>;
}

export default async function AdminProvePage({ searchParams }: PageProps) {
  const member = await getAdminMember();
  const { lista } = await searchParams;

  if (!member || !canManageBookings(member.roles)) {
    redirect("/admin/associati");
  }

  // Compat bookmark: Tutte → Passate
  if (lista === "tutte") {
    redirect("/admin/prove?lista=passate");
  }

  const parsed = parsePrenotazioniLista(lista);
  const filter =
    parsed === "prossime"
      ? "upcoming"
      : parsed === "passate"
        ? "past"
        : parsed === "cestino"
          ? "cancelled"
          : "pending_approval";

  const title =
    parsed === "prossime"
      ? "Prossime prove"
      : parsed === "passate"
        ? "Prove passate"
        : parsed === "cestino"
          ? "Cestino"
          : "Da approvare";

  const subtitle =
    parsed === "da-approvare"
      ? "Approva o rifiuta le richieste in fascia 6–12 ore."
      : parsed === "prossime"
        ? "Prenotazioni sala prove confermate (o in pagamento) con data futura. Le lezioni non compaiono qui."
        : parsed === "cestino"
          ? "Prenotazioni annullate. Restano in elenco, non si cancellano dal database."
          : "Prenotazioni sala prove già svolte, dalla più recente. Le lezioni non compaiono qui.";

  return (
    <div className="min-w-0 max-w-full space-y-4">
      <div className="min-w-0 max-w-full">
        <h2 className="text-xl font-semibold text-[var(--brand)] sm:text-2xl">
          {title}
        </h2>
        <p className="mt-1 text-sm text-neutral-600">{subtitle}</p>
      </div>
      <BookingsAdminPanel initialFilter={filter} />
    </div>
  );
}
