"use client";

import { usePathname } from "next/navigation";

import { PrenotazioniWorkspaceNav } from "@/components/admin/prenotazioni-workspace-nav";
import { StatsWorkspaceNav } from "@/components/admin/stats-workspace-nav";
import { isSalePrenotazioniAdminPath } from "@/lib/admin/stats-nav";

/** Promo e calendario sale: stesso segmento Stats mobile «Sale e prenotazioni». */
export function PrenotazioniLayoutNav() {
  const pathname = usePathname();
  if (isSalePrenotazioniAdminPath(pathname)) {
    return <StatsWorkspaceNav />;
  }
  return <PrenotazioniWorkspaceNav />;
}