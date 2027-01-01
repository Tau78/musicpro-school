"use client";

import Link from "next/link";
import { useState } from "react";

export function BandAlignmentBanner() {
  const [whyOpen, setWhyOpen] = useState(false);

  return (
  <section className="mt-3 min-w-0 max-w-full rounded-2xl border border-[var(--brand)]/25 bg-[var(--brand)]/5 px-4 py-3 sm:mt-4">
      <p className="text-sm font-semibold text-[var(--brand)]">
        Allineati alla novità
      </p>
      <p className="mt-1 text-xs leading-relaxed text-neutral-700 sm:text-sm">
        Da <strong>1 febbraio</strong> dovrai indicare chi viene con te in sala
        durante le prove. Crea già ora la tua <strong>Band</strong> — la
        prenotazione sarà molto più semplice.{" "}
        <strong>Fino a fine gennaio</strong> puoi ancora prenotare come oggi.
      </p>
      <div className="mt-3 flex min-w-0 max-w-full flex-wrap gap-2">
        <Link
          href="/dashboard/band"
          className="rounded-lg bg-[var(--brand)] px-3 py-2 text-xs font-medium text-white hover:bg-[var(--brand)]/90 sm:text-sm"
        >
          Crea Band
        </Link>
        <button
          type="button"
          onClick={() => setWhyOpen((open) => !open)}
          className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 sm:text-sm"
        >
          Perché questa novità?
        </button>
      </div>
      {whyOpen ? (
        <p className="mt-3 border-t border-[var(--brand)]/15 pt-3 text-xs leading-relaxed text-neutral-700 sm:text-sm">
          La nostra Associazione tutela, assicura e rispetta ogni associato: per
          ognuno di voi ci teniamo che sia «casa». Questo significa anche fare
          le cose per bene ed essere in regola con iscrizione e quote
          associative. Per questo <strong>da febbraio</strong> gli accessi
          andranno segnalati per singola persona. Ogni tanto possiamo verificare
          in sede che gli accessi corrispondano — è per tutelare le sale e chi le
          usa.
        </p>
      ) : null}
    </section>
  );
}