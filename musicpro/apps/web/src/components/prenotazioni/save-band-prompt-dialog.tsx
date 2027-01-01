"use client";

import { useState } from "react";

export function SaveBandPromptDialog({
  open,
  loading,
  error,
  onDismiss,
  onSubmit,
}: {
  open: boolean;
  loading: boolean;
  error: string | null;
  onDismiss: () => void;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState("");

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex min-w-0 items-end justify-center bg-black/40 p-4 sm:items-center"
      role="presentation"
      onClick={onDismiss}
    >
      <div
        className="max-h-[min(100dvh,32rem)] w-full min-w-0 max-w-md overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-4 shadow-xl sm:p-5"
        role="dialog"
        aria-labelledby="save-band-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2
          id="save-band-title"
          className="text-base font-medium text-[var(--brand)]"
        >
          Vuoi salvare come Band?
        </h2>
        <p className="mt-2 text-xs text-neutral-600 sm:text-sm">
          La prossima volta potrai selezionarla in un tap. Servono almeno due
          persone in band.
        </p>
        <label className="mt-4 block text-xs font-medium text-neutral-700">
          Nome band
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            className="mt-1 w-full min-w-0 max-w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            placeholder="Es. I Re del Rumore"
          />
        </label>
        {error ? (
          <p className="mt-2 text-xs text-red-700 sm:text-sm">{error}</p>
        ) : null}
        <div className="mt-4 flex min-w-0 max-w-full flex-wrap gap-2">
          <button
            type="button"
            disabled={loading || name.trim().length < 2}
            onClick={() => onSubmit(name.trim())}
            className="rounded-lg bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
          >
            {loading ? "Salvataggio…" : "Salva Band"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onDismiss}
            className="rounded-lg border border-neutral-300 px-4 py-2.5 text-sm"
          >
            Non ora
          </button>
        </div>
      </div>
    </div>
  );
}