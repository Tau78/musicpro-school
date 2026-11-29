"use client";

import { useState } from "react";

import {
  ASSOCIATION_BANK_HOLDER,
  ASSOCIATION_BANK_IBAN,
} from "@/lib/associazione-bank";

type AssociationBankTransferProps = {
  causaleHint?: string;
};

export function AssociationBankTransfer({
  causaleHint,
}: AssociationBankTransferProps) {
  const [copied, setCopied] = useState<"iban" | "causale" | null>(null);

  async function copy(text: string, field: "iban" | "causale") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(field);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard opzionale */
    }
  }

  return (
    <div className="rounded-xl border border-neutral-200/90 bg-neutral-50/80 px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
        Paga con bonifico
      </p>
      <dl className="mt-3 space-y-2 text-sm text-neutral-800">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
          <dt className="text-neutral-600">Intestatario</dt>
          <dd className="font-medium text-[var(--brand)]">{ASSOCIATION_BANK_HOLDER}</dd>
        </div>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <dt className="shrink-0 text-neutral-600">IBAN</dt>
          <dd className="flex min-w-0 items-center gap-2">
            <span className="font-mono text-xs sm:text-sm">{ASSOCIATION_BANK_IBAN}</span>
            <button
              type="button"
              onClick={() => void copy(ASSOCIATION_BANK_IBAN, "iban")}
              className="shrink-0 rounded-lg border border-[var(--brand)]/25 px-2 py-1 text-xs font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5"
            >
              {copied === "iban" ? "Copiato" : "Copia"}
            </button>
          </dd>
        </div>
        {causaleHint ? (
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-t border-neutral-200/80 pt-2">
            <dt className="text-neutral-600">Causale consigliata</dt>
            <dd className="flex min-w-0 max-w-full flex-col items-end gap-1">
              <span className="text-right text-xs text-neutral-800">{causaleHint}</span>
              <button
                type="button"
                onClick={() => void copy(causaleHint, "causale")}
                className="shrink-0 rounded-lg border border-neutral-300 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-white"
              >
                {copied === "causale" ? "Copiato" : "Copia causale"}
              </button>
            </dd>
          </div>
        ) : null}
      </dl>
      <p className="mt-3 text-xs text-neutral-500">
        Dopo il bonifico la segreteria accredita il saldo (di solito entro 1–2 giorni
        lavorativi).
      </p>
    </div>
  );
}