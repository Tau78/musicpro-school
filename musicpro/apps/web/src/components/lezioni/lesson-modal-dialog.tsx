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
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-modal-dialog-title"
        className={`relative z-10 w-full min-w-0 ${wide ? "max-w-lg" : "max-w-md"} overflow-x-clip overflow-y-auto rounded-xl bg-white p-4 shadow-lg sm:p-6`}
      >
        <div className="flex items-start justify-between gap-3">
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
        <div className="mt-2">{children}</div>
      </div>
    </div>
  );
}