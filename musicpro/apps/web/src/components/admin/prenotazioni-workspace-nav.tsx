"use client";

import { useMemo, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import {
  AdminWorkspaceNav,
  type AdminWorkspaceNavGroup,
} from "@/components/admin/admin-workspace-nav";
import { SALE_PRENOTAZIONI_HREFS } from "@/lib/admin/stats-nav";

export type PrenotazioniNavGroup = AdminWorkspaceNavGroup;

export const ADMIN_PRENOTAZIONI_NAV: readonly PrenotazioniNavGroup[] = [
  {
    label: "Sale e prenotazioni",
    items: [
      { href: SALE_PRENOTAZIONI_HREFS.calendario, label: "Calendario sale" },
      { href: SALE_PRENOTAZIONI_HREFS.promo, label: "Promo" },
    ],
  },
] as const;

function IconCalendar({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

const ITEM_ICONS: Record<string, ReactNode> = {
  "Calendario sale": <IconCalendar />,
  Promo: <IconCalendar />,
};

function resolvePrenotazioniActiveHref(pathname: string): string | null {
  if (
    pathname === SALE_PRENOTAZIONI_HREFS.calendario ||
    pathname.startsWith(`${SALE_PRENOTAZIONI_HREFS.calendario}/`)
  ) {
    return SALE_PRENOTAZIONI_HREFS.calendario;
  }
  if (
    pathname === SALE_PRENOTAZIONI_HREFS.promo ||
    pathname.startsWith(`${SALE_PRENOTAZIONI_HREFS.promo}/`)
  ) {
    return SALE_PRENOTAZIONI_HREFS.promo;
  }
  return null;
}

export function PrenotazioniWorkspaceNav() {
  const pathname = usePathname();
  const activeHref = useMemo(
    () => resolvePrenotazioniActiveHref(pathname),
    [pathname],
  );

  return (
    <AdminWorkspaceNav
      title="Sale e prenotazioni"
      groups={ADMIN_PRENOTAZIONI_NAV}
      activeHref={activeHref}
      segmentAriaLabel="Sezioni sale e prenotazioni"
      itemIcons={ITEM_ICONS}
    />
  );
}
