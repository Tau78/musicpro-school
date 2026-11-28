"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOptimistic, useTransition } from "react";

import {
  NavIconCalendar,
  NavIconHome,
  NavIconLezioni,
} from "@/components/admin/admin-nav-icons";

const ITEMS = [
  { key: "casa", label: "Casa", href: "/dashboard" },
  { key: "giorno", label: "Giorno", href: "/lezioni/oggi" },
  { key: "corsi", label: "Corsi", href: "/lezioni/corsi" },
  { key: "soldi", label: "Soldi", href: "/lezioni/notule" },
  { key: "scuola", label: "Scuola", href: "/lezioni/impostazioni" },
] as const;

type ItemKey = (typeof ITEMS)[number]["key"];

export function TeacherTabBar({
  placement = "bar",
}: {
  placement?: "bar" | "inline";
}) {
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [optimisticPath, setOptimisticPath] = useOptimistic(pathname);

  function desktopClass(active: boolean) {
    const pad = placement === "inline" ? "px-2.5 py-1.5" : "px-4 py-3";
    return `touch-manipulation border-b-2 ${pad} text-sm font-medium transition-colors ${
      active
        ? "border-[var(--brand-accent)] text-white"
        : "border-transparent text-white/70 hover:text-white"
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
        aria-label="Sezioni docente"
      >
        <div
          className={
            placement === "inline"
              ? "flex min-w-0 max-w-full gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : "mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          }
        >
          {ITEMS.map((item) => {
            const active = isItemActive(item.key, optimisticPath);
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch
                onClick={() => {
                  startTransition(() => setOptimisticPath(item.href));
                }}
                className={`shrink-0 whitespace-nowrap ${desktopClass(active)}`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white md:hidden"
        aria-label="Navigazione docente"
      >
        <div className="flex min-w-0 max-w-full pb-[max(0.625rem,env(safe-area-inset-bottom,0.625rem))] pt-1">
          {ITEMS.map((item) => {
            const active = isItemActive(item.key, optimisticPath);
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                onClick={() => {
                  startTransition(() => setOptimisticPath(item.href));
                }}
                className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-1.5 touch-manipulation ${
                  active ? "text-[var(--brand)]" : "text-neutral-500"
                }`}
              >
                <ItemIcon name={item.key} />
                <span className="max-w-full truncate text-[10px] font-medium leading-none">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function isItemActive(key: ItemKey, pathname: string): boolean {
  if (key === "casa") {
    return (
      pathname === "/dashboard" ||
      pathname === "/lezioni" ||
      (pathname.startsWith("/dashboard/") &&
        !pathname.startsWith("/dashboard/impostazioni"))
    );
  }
  if (key === "giorno") {
    return (
      pathname.startsWith("/lezioni/oggi") ||
      pathname.startsWith("/lezioni/calendario")
    );
  }
  if (key === "corsi") {
    return (
      pathname.startsWith("/lezioni/corsi") ||
      pathname.startsWith("/lezioni/richieste")
    );
  }
  if (key === "soldi") {
    return (
      pathname.startsWith("/lezioni/notule") ||
      pathname.startsWith("/lezioni/fatture")
    );
  }
  return pathname.startsWith("/lezioni/impostazioni");
}

function ItemIcon({ name }: { name: ItemKey }) {
  if (name === "casa") return <NavIconHome />;
  if (name === "giorno") return <NavIconCalendar />;
  if (name === "corsi") return <NavIconLezioni />;
  if (name === "soldi") return <SoldiIcon />;
  return <ScuolaIcon />;
}

function SoldiIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden
    >
      <path d="M4 10h12M4 14h10" />
      <path d="M19 6.5A8 8 0 1 0 19 17.5" />
    </svg>
  );
}

function ScuolaIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden
    >
      <path d="m3 10 9-5 9 5-9 5-9-5Z" />
      <path d="M7 12.5v4.2c0 .7 2.2 2.3 5 2.3s5-1.6 5-2.3v-4.2" />
    </svg>
  );
}
