"use client";

import { useMemo, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import {
  AdminWorkspaceNav,
  type AdminWorkspaceNavGroup,
} from "@/components/admin/admin-workspace-nav";
export type PrenotazioniNavGroup = AdminWorkspaceNavGroup;

export const ADMIN_PRENOTAZIONI_NAV: readonly PrenotazioniNavGroup[] = [
  {
    label: "Calendario",
    items: [
      { href: "/admin/prenotazioni/calendario", label: "Calendario" },
    ],
  },
  {
    label: "Promo",
    items: [{ href: "/admin/prenotazioni/last-minute", label: "Last minute" }],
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
  Calendario: <IconCalendar />,
};

function resolvePrenotazioniActiveHref(pathname: string): string | null {
  if (pathname === "/admin/prenotazioni/calendario") {
    return "/admin/prenotazioni/calendario";
  }
  if (pathname === "/admin/prenotazioni/last-minute") {
    return "/admin/prenotazioni/last-minute";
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
      title="Prenotazioni"
      groups={ADMIN_PRENOTAZIONI_NAV}
      activeHref={activeHref}
      segmentAriaLabel="Sezioni prenotazioni"
      itemIcons={ITEM_ICONS}
    />
  );
}
