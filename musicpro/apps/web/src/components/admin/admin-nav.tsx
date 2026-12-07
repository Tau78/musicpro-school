"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useOptimistic, useTransition, type ReactNode } from "react";

import { isSalePrenotazioniAdminPath, isStatsPath } from "@/lib/admin/stats-nav";
import {
  NavIconCalendar,
  NavIconCredits,
  NavIconDocumenti,
  NavIconHome,
  NavIconLezioni,
  NavIconProve,
  NavIconMarket,
  NavIconRimborsi,
  NavIconRubrica,
  NavIconStats,
} from "@/components/admin/admin-nav-icons";
interface AdminNavProps {
  showRubrica: boolean;
  showLezioni: boolean;
  showPrenotazioni: boolean;
  showShop?: boolean;
  showDocumenti: boolean;
  showSchoolMarket: boolean;
  showRimborsi: boolean;
  showImpostazioni: boolean;
  showWebsite: boolean;
  documentiHref: string;
  settingsHref: string;
  /** `inline`: menu nella stessa riga dell’header. `bar`: riga sotto. */
  placement?: "bar" | "inline";
}

type NavKey =
  | "home"
  | "rubrica"
  | "lezioni"
  | "stats"
  | "prenotazioni"
  | "prove"
  | "shop"
  | "documenti"
  | "market"
  | "rimborsi";

type NavDef = {
  key: NavKey;
  label: string;
  mobileLabel: string;
  href: string;
  mobileHref?: string;
  mobileIcon: ReactNode;
  /** Escluso dalla tab bar iPhone (resta in nav desktop). */
  hideOnMobile?: boolean;
  /** Solo tab bar mobile, non nella riga header desktop. */
  mobileOnly?: boolean;
};

const SHOP_MOBILE_NAV: NavDef = {
  key: "shop",
  label: "Crediti",
  mobileLabel: "Crediti",
  href: "/admin/shop",
  mobileIcon: <NavIconCredits />,
  mobileOnly: true,
};

const NAV_DEFS: NavDef[] = [
  {
    key: "home",
    label: "Home",
    mobileLabel: "Casa",
    href: "/dashboard",
    mobileIcon: <NavIconHome />,
  },
  {
    key: "prenotazioni",
    label: "Prenotazioni",
    mobileLabel: "Calendario",
    href: "/admin/prenotazioni",
    mobileHref: "/admin/prenotazioni/calendario",
    mobileIcon: <NavIconCalendar />,
    hideOnMobile: true,
  },
  {
    key: "prove",
    label: "Prove",
    mobileLabel: "Prove",
    href: "/admin/prove",
    mobileIcon: <NavIconProve />,
  },
  {
    key: "lezioni",
    label: "Scuola",
    mobileLabel: "Scuola",
    href: "/admin/lezioni/oggi",
    mobileHref: "/admin/lezioni/oggi",
    mobileIcon: <NavIconLezioni />,
  },
  {
    key: "rubrica",
    label: "Rubrica",
    mobileLabel: "Rubrica",
    href: "/admin/associati",
    mobileIcon: <NavIconRubrica />,
  },
  {
    key: "documenti",
    label: "Documenti",
    mobileLabel: "Documenti",
    href: "/admin/documenti",
    mobileIcon: <NavIconDocumenti />,
  },
  {
    key: "stats",
    label: "Stats",
    mobileLabel: "Stats",
    href: "/admin/stats",
    mobileIcon: <NavIconStats />,
  },
  {
    key: "market",
    label: "Market scuola",
    mobileLabel: "Market",
    href: "/admin/market",
    mobileIcon: <NavIconMarket />,
    hideOnMobile: true,
  },
  {
    key: "rimborsi",
    label: "Rimborsi",
    mobileLabel: "Rimborsi",
    href: "/admin/rimborsi",
    mobileIcon: <NavIconRimborsi />,
  },
];

/** Tab bar iPhone: Casa · Prove · Crediti · Scuola · Rubrica · Documenti · Stats */
const MOBILE_BAR_ORDER: NavKey[] = [
  "home",
  "prove",
  "shop",
  "lezioni",
  "rubrica",
  "documenti",
  "stats",
];

export function AdminNav({
  showRubrica,
  showLezioni,
  showPrenotazioni,
  showShop = false,
  showDocumenti,
  showSchoolMarket,
  showRimborsi,
  documentiHref,
  placement = "bar",
}: AdminNavProps) {
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [optimisticPath, setOptimisticPath] = useOptimistic(pathname);

  const visibleItems = useMemo(() => {
    const items = NAV_DEFS.filter((item) => {
      if (item.key === "home") return true;
      if (item.key === "rubrica") return showRubrica;
      if (item.key === "lezioni") return showLezioni;
      // Stats al posto di Note: serve gestione prenotazioni (sale / incassi).
      if (item.key === "stats") return showPrenotazioni;
      if (item.key === "prenotazioni") return showPrenotazioni;
      if (item.key === "prove") return showPrenotazioni;
      if (item.key === "documenti") return showDocumenti;
      if (item.key === "market") return showSchoolMarket;
      if (item.key === "rimborsi") return false;
      return false;
    }).map((item) => {
      if (item.key === "documenti") return { ...item, href: documentiHref };
      return item;
    });
    return items.filter((item) => !item.mobileOnly);
  }, [
    documentiHref,
    showDocumenti,
    showSchoolMarket,
    showLezioni,
    showPrenotazioni,
    showRimborsi,
    showRubrica,
  ]);

  const mobileItems = useMemo(() => {
    const byKey = new Map<NavKey, NavDef>();
    for (const item of visibleItems) {
      if (!item.hideOnMobile) {
        byKey.set(item.key, item);
      }
    }
    if (showShop) {
      byKey.set("shop", SHOP_MOBILE_NAV);
    }
    const items: NavDef[] = [];
    for (const key of MOBILE_BAR_ORDER) {
      const item = byKey.get(key);
      if (item) items.push(item);
    }
    return items;
  }, [visibleItems, showShop]);

  function navLinkClass(active: boolean) {
    const pad = placement === "inline" ? "px-2.5 py-1.5" : "px-4 py-3";
    return `touch-manipulation border-b-2 ${pad} text-sm font-medium transition-colors ${
      active
        ? "border-[var(--brand-accent)] text-white"
        : "border-transparent text-white/70 hover:text-white"
    }`;
  }

  function mobileLinkClass(active: boolean) {
    return `flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-1.5 touch-manipulation ${
      active ? "text-[var(--brand)]" : "text-neutral-500"
    }`;
  }

  return (
    <>
      <nav
        className={
          placement === "inline"
            ? "hidden min-w-0 flex-1 md:flex md:justify-center"
            : "hidden border-b border-white/10 md:block"
        }
      >
        <div
          className={
            placement === "inline"
              ? "flex min-w-0 max-w-full gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : "mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          }
        >
          {visibleItems.map((item) => {
            const active = isNavItemActive(
              item.key,
              item.href,
              optimisticPath,
            );
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch
                onClick={() => {
                  startTransition(() => setOptimisticPath(item.href));
                }}
                className={`shrink-0 whitespace-nowrap ${navLinkClass(active)}`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white md:hidden"
        aria-label="Navigazione principale"
      >
        <div className="flex min-w-0 max-w-full pb-[max(0.625rem,env(safe-area-inset-bottom,0.625rem))] pt-1">
          {mobileItems.map((item) => {
            const href = item.mobileHref ?? item.href;
            const active = isNavItemActive(item.key, item.href, optimisticPath);
            return (
              <Link
                key={item.key}
                href={href}
                prefetch
                aria-current={active ? "page" : undefined}
                aria-label={item.mobileLabel}
                title={item.mobileLabel}
                onClick={() => {
                  startTransition(() => setOptimisticPath(href));
                }}
                className={mobileLinkClass(active)}
              >
                {item.mobileIcon}
                <span className="max-w-full truncate text-[9px] font-medium leading-none">
                  {item.mobileLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function isNavItemActive(
  key: NavKey,
  href: string,
  pathname: string,
): boolean {
  if (key === "home") {
    return (
      pathname === "/dashboard" ||
      (pathname.startsWith("/dashboard/") &&
        !pathname.startsWith("/dashboard/impostazioni"))
    );
  }
  if (key === "documenti") {
    return (
      pathname.startsWith("/admin/documenti") ||
      pathname.startsWith("/admin/rimborsi")
    );
  }
  if (key === "market") return pathname.startsWith("/admin/market");
  if (key === "stats") return isStatsPath(pathname);
  if (key === "prenotazioni") {
    return (
      pathname.startsWith("/admin/prenotazioni") &&
      !pathname.startsWith("/admin/prenotazioni/lista") &&
      !isSalePrenotazioniAdminPath(pathname)
    );
  }
  if (key === "prove") {
    return (
      pathname.startsWith("/admin/prove") ||
      pathname.startsWith("/admin/prenotazioni/lista")
    );
  }
  if (key === "shop") return pathname.startsWith("/admin/shop");
  if (key === "lezioni") return pathname.startsWith("/admin/lezioni");
  return pathname.startsWith(href);
}
