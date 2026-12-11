"use client";

import { useMemo, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import {
  AdminWorkspaceNav,
  type AdminWorkspaceNavGroup,
} from "@/components/admin/admin-workspace-nav";
import { parsePrenotazioniLista } from "@/lib/admin/prenotazioni-nav";

const PROVE_BASE = "/admin/prove";

export const ADMIN_PROVE_NAV: readonly AdminWorkspaceNavGroup[] = [
  {
    label: "Prove",
    items: [
      { href: PROVE_BASE, label: "Da approvare" },
      { href: `${PROVE_BASE}?lista=prossime`, label: "Prossime" },
      { href: `${PROVE_BASE}?lista=passate`, label: "Passate" },
      { href: `${PROVE_BASE}?lista=cestino`, label: "Cestino" },
    ],
  },
] as const;

function IconInbox({ className = "h-3.5 w-3.5" }: { className?: string }) {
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
      <path d="M22 13h-6l-2 3H10l-2-3H2" />
      <path d="M5.45 5.11 2 13v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-7.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z" />
    </svg>
  );
}

function IconList({ className = "h-3.5 w-3.5" }: { className?: string }) {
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
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}

function IconTrash({ className = "h-3.5 w-3.5" }: { className?: string }) {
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
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
    </svg>
  );
}

const ITEM_ICONS: Record<string, ReactNode> = {
  "Da approvare": <IconInbox />,
  Prossime: <IconList />,
  Passate: <IconList />,
  Cestino: <IconTrash />,
};

function resolveProveActiveHref(
  pathname: string,
  lista: ReturnType<typeof parsePrenotazioniLista>,
): string | null {
  if (pathname !== PROVE_BASE) return null;
  if (lista === "da-approvare") return PROVE_BASE;
  return `${PROVE_BASE}?lista=${lista}`;
}

export function ProveWorkspaceNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lista = parsePrenotazioniLista(searchParams.get("lista"));
  const activeHref = useMemo(
    () => resolveProveActiveHref(pathname, lista),
    [pathname, lista],
  );

  return (
    <AdminWorkspaceNav
      title="Prove"
      groups={ADMIN_PROVE_NAV}
      activeHref={activeHref}
      segmentAriaLabel="Filtri prove"
      itemIcons={ITEM_ICONS}
    />
  );
}