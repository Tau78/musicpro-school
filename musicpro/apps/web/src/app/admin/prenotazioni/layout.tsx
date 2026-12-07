import { Suspense } from "react";

import { PrenotazioniLayoutNav } from "@/components/admin/prenotazioni-layout-nav";

export default function AdminPrenotazioniLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 sm:space-y-4">
      <Suspense fallback={null}>
        <PrenotazioniLayoutNav />
      </Suspense>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
