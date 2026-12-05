"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ASSOCIATE_GUIDE_SECTIONS } from "@/components/dashboard/associate-guide-content";
import {
  environmentLabel,
  formatBuiltAtRome,
  getAppBuildInfo,
} from "@/lib/app-build-info";

function GuideIcon({ size = 22 }: { size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center font-semibold leading-none"
      style={{ fontSize: size * 0.78 }}
      aria-hidden
    >
      ?
    </span>
  );
}

export function AssociateGuideButton({
  className,
  label = "Guida",
}: {
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();
  const info = getAppBuildInfo();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const dialog = open ? (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      style={{
        paddingBottom: "max(0px, env(safe-area-inset-bottom))",
        paddingTop: "max(0px, env(safe-area-inset-top))",
      }}
      onClick={() => setOpen(false)}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="associate-guide-title"
        className="flex max-h-[min(92dvh,40rem)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3">
          <h2
            id="associate-guide-title"
            className="text-lg font-semibold text-[var(--brand)]"
          >
            Guida rapida
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-[var(--brand)] hover:bg-neutral-100"
          >
            Chiudi
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <p className="text-sm text-neutral-600">
            Come muoverti in MusicPro School dall’app o dal browser.
          </p>
          <ul className="mt-4 space-y-4">
            {ASSOCIATE_GUIDE_SECTIONS.map((section) => (
              <li key={section.title}>
                <h3 className="text-sm font-semibold text-neutral-900">
                  {section.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-neutral-600">
                  {section.body}
                </p>
              </li>
            ))}
          </ul>
          <details className="mt-6 border-t border-neutral-100 pt-4">
            <summary className="cursor-pointer text-xs font-medium text-neutral-500">
              Informazioni app
            </summary>
            <dl className="mt-2 space-y-1 text-xs text-neutral-600">
              <div>
                Versione {info.version} · build {info.buildId}
              </div>
              <div>{formatBuiltAtRome(info.builtAtIso)}</div>
              <div>{environmentLabel(info.environment)}</div>
            </dl>
          </details>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
        className={
          className ??
          "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-[var(--brand)]"
        }
      >
        <GuideIcon size={22} />
      </button>
      {mounted && dialog ? createPortal(dialog, document.body) : null}
    </>
  );
}