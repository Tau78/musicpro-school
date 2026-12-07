"use client";

import { useEffect, useId, useState } from "react";

export function CollapsibleSection({
  title,
  description,
  defaultOpen = false,
  className = "",
  id: sectionId,
  badge,
  children,
}: {
  title: string;
  description?: string;
  defaultOpen?: boolean;
  className?: string;
  /** Apre la sezione se l’URL ha `#sectionId`. */
  id?: string;
  badge?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  useEffect(() => {
    if (!sectionId || typeof window === "undefined") return;
    if (window.location.hash === `#${sectionId}`) {
      setOpen(true);
    }
  }, [sectionId]);

  return (
    <section
      id={sectionId}
      className={`overflow-hidden rounded-xl border border-neutral-200 bg-white ${className}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left touch-manipulation hover:bg-neutral-50 sm:gap-3 sm:px-4 sm:py-3"
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[var(--brand)] sm:text-base">
              {title}
            </span>
            {badge != null ? (
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-neutral-700">
                {badge}
              </span>
            ) : null}
          </span>
          {description ? (
            <span className="mt-0.5 block text-xs text-neutral-500">
              {description}
            </span>
          ) : null}
        </span>
        <span
          aria-hidden
          className={`mt-0.5 shrink-0 text-xs text-neutral-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        >
          ▾
        </span>
      </button>
      {open ? (
        <div
          id={panelId}
          className="space-y-3 border-t border-neutral-100 px-3 py-3 sm:space-y-4 sm:px-4 sm:py-4"
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}
