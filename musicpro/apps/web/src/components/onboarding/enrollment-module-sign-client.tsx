"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  PayrollSignPad,
  type PayrollSignPadHandle,
} from "@/components/lezioni/payroll-sign-pad";

function signatureSrc(data: string): string {
  const raw = data.trim();
  if (!raw) return "";
  return raw.startsWith("data:") ? raw : `data:image/png;base64,${raw}`;
}

export function EnrollmentModuleSignClient({
  associateLabel,
  existingSignatureData,
  anagraficaSummary,
}: {
  associateLabel: string;
  existingSignatureData: string | null;
  anagraficaSummary: string;
}) {
  const padRef = useRef<PayrollSignPadHandle>(null);
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [showNewSignature, setShowNewSignature] = useState(
    !existingSignatureData,
  );

  async function handleSave() {
    setError(null);
    const png = padRef.current?.capture();
    if (!png) {
      setError("Disegna la firma sul riquadro prima di salvare.");
      return;
    }
    setSubmitting(true);
    setDone(true);
    try {
      const res = await fetch("/api/onboarding/enrollment-module", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signaturePngBase64: png }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };
      if (!res.ok || !data.success) {
        setDone(false);
        setError(data.message || "Salvataggio non riuscito.");
        return;
      }
      router.refresh();
    } catch {
      setDone(false);
      setError("Errore di rete. Riprova.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <section className="rounded-xl border border-green-200 bg-green-50 p-6">
        <h2 className="text-lg font-medium text-green-950">Modulo completato</h2>
        <p className="mt-2 text-sm text-green-900">
          Abbiamo registrato la tua firma. A breve riceverai via email il modulo
          completo in PDF da conservare{submitting ? " (invio in corso…)" : ""}.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-flex rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
        >
          Torna alla dashboard
        </Link>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="text-lg font-medium text-[var(--brand)]">Anagrafica</h2>
        <p className="mt-2 text-sm text-neutral-700">{associateLabel}</p>
        <p className="mt-1 text-sm text-neutral-600">{anagraficaSummary}</p>
        <Link
          href="/dashboard/impostazioni#dati-personali"
          className="mt-3 inline-block text-sm font-medium text-[var(--brand)] underline-offset-2 hover:underline"
        >
          Modifica dati personali
        </Link>
      </section>

      <section className="rounded-xl border border-neutral-200 bg-white p-6">
        <h2 className="text-lg font-medium text-[var(--brand)]">Firma digitale</h2>
        {existingSignatureData && !showNewSignature ? (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-neutral-600">
              Risulta già una firma sull&apos;iscrizione di quest&apos;anno.
            </p>
            <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={signatureSrc(existingSignatureData)}
                alt="Firma registrata"
                className="mx-auto max-h-32 w-full max-w-md object-contain"
              />
            </div>
            <button
              type="button"
              className="text-sm font-medium text-[var(--brand)] underline-offset-2 hover:underline"
              onClick={() => setShowNewSignature(true)}
            >
              Inserisci una nuova firma
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-neutral-600">
              Firma con il dito o il mouse nel riquadro sotto (come sul modulo
              cartaceo).
            </p>
            <PayrollSignPad ref={padRef} disabled={submitting} />
            {existingSignatureData ? (
              <button
                type="button"
                className="text-sm text-neutral-600 underline-offset-2 hover:underline"
                onClick={() => setShowNewSignature(false)}
              >
                Annulla e tieni la firma attuale
              </button>
            ) : null}
          </div>
        )}

        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}

        {showNewSignature || !existingSignatureData ? (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave()}
            className="mt-4 inline-flex rounded-lg bg-[var(--brand)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
          >
            Conferma firma e invia modulo
          </button>
        ) : null}
      </section>
    </div>
  );
}