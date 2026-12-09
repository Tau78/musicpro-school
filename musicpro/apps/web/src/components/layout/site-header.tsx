import Link from "next/link";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";

type NavLink = {
  href: string;
  label: string;
  mobileLabel?: string;
};

type SiteHeaderProps = {
  eyebrow?: string;
  title?: string;
  navLinks?: NavLink[];
  actions?: ReactNode;
};

export function SiteHeader({
  eyebrow,
  title,
  navLinks = [],
  actions,
}: SiteHeaderProps) {
  return (
    <header className="associate-glass-header">
      <div className="mx-auto flex max-w-5xl min-w-0 items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
        <div className="flex min-w-0 shrink items-center gap-3 sm:gap-6">
          <BrandLogo size="sm" />
          {title ? (
            <div className="hidden min-w-0 border-l border-neutral-200 pl-4 sm:block sm:pl-6">
              {eyebrow ? (
                <p className="text-xs font-medium uppercase tracking-wide text-[var(--brand-accent)]">
                  {eyebrow}
                </p>
              ) : null}
              <h1 className="truncate text-lg font-semibold text-[var(--brand)]">
                {title}
              </h1>
            </div>
          ) : null}
        </div>

        <span className="flex shrink-0 items-center gap-1 sm:gap-2">
          {navLinks.length > 0 ? (
            <nav className="flex items-center gap-0.5 sm:gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  title={link.label}
                  className="max-w-[5.5rem] rounded-lg px-1.5 py-2 text-center text-[10px] font-medium leading-snug text-neutral-600 transition hover:bg-neutral-100 hover:text-[var(--brand)] sm:max-w-none sm:whitespace-nowrap sm:px-3 sm:text-left sm:text-sm"
                >
                  <span className="sm:hidden">
                    {link.mobileLabel ?? link.label}
                  </span>
                  <span className="hidden sm:inline">{link.label}</span>
                </Link>
              ))}
            </nav>
          ) : null}
          {actions}
        </span>
      </div>
      {title ? (
        <div className="border-t border-neutral-100 px-4 py-2.5 sm:hidden">
          <div className="mx-auto min-w-0 max-w-5xl">
            {eyebrow ? (
              <p className="text-xs font-medium uppercase tracking-wide text-[var(--brand-accent)]">
                {eyebrow}
              </p>
            ) : null}
            <h1 className="truncate text-lg font-semibold text-[var(--brand)]">
              {title}
            </h1>
          </div>
        </div>
      ) : null}
    </header>
  );
}