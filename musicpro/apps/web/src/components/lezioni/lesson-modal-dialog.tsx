"use client";

import type { ReactNode } from "react";

export function LessonModalDialog({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 box-border flex h-[100dvh] max-h-[100dvh] w-full max-w-full items-end justify-center overflow-hidden bg-black/40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Chiudi"
        className="absolute inset-0 z-0 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-modal-dialog-title"
        className={`relative z-10 flex max-h-[min(calc(100dvh-1.5rem-env(safe-area-inset-bottom)),42rem)] w-full min-w-0 flex-col ${wide ? "max-w-lg" : "max-w-md"} overflow-hidden rounded-xl bg-white shadow-lg`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-neutral-100 px-4 pb-2 pt-4 sm:px-6 sm:pt-6">
          <h3
            id="lesson-modal-dialog-title"
            className="text-lg font-semibold text-[var(--brand)]"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 text-sm text-neutral-500 hover:text-neutral-800"
          >
            Chiudi
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-x-clip overflow-y-auto px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
          {children}
        </div>
      </div>
    </div>
  );
}