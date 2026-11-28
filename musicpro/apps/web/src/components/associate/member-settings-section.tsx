"use client";

import { useId, useState, type ReactNode } from "react";

type MemberSettingsSectionProps = {
  id: string;
  title: string;
  description?: string;
  summary?: string;
  badge?: ReactNode;
  icon?: string;
  defaultOpen?: boolean;
  accentClass?: string;
  children: ReactNode;
};

export function MemberSettingsSection({
  id,
  title,
  description,
  summary,
  badge,
  icon,
  defaultOpen = false,
  accentClass = "from-[var(--brand)]/[0.06]",
  children,
}: MemberSettingsSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const headingId = useId();
  const panelId = useId();

  return (
    <section id={id} className="glass-card min-w-0 max-w-full overflow-hidden p-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        id={headingId}
        onClick={() => setOpen((value) => !value)}
        className={`flex w-full min-w-0 items-start gap-3 border-0 bg-gradient-to-br ${accentClass} to-transparent px-4 py-3.5 text-left touch-manipulation transition hover:bg-black/[0.02] sm:px-5 sm:py-4`}
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${accentClass} to-transparent text-lg`}
          aria-hidden
        >
          {icon ?? "▸"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-display text-base font-semibold text-[var(--brand)] sm:text-lg">
              {title}
            </span>
            {badge}
          </span>
          {description ? (
            <span className="mt-0.5 block text-xs text-neutral-600 sm:text-sm">
              {description}
            </span>
          ) : null}
          {!open && summary ? (
            <span className="mt-1 block truncate text-xs text-neutral-500">
              {summary}
            </span>
          ) : null}
        </span>
        <span
          className={`mt-1 shrink-0 text-neutral-400 transition-transform ${
            open ? "rotate-90" : ""
          }`}
          aria-hidden
        >
          ›
        </span>
      </button>
      {open ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headingId}
          className="border-t border-white/70 px-4 py-4 sm:px-5 sm:py-5"
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}