"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { GiftInstrumentSlug } from "@/lib/regalo-musica/config";

type PricingInfo = {
  fiscalYear: number;
  quotaCents: number;
  packCents: number;
  packHours: number;
  maxPacks: number;
  instruments: Array<{ slug: string; label: string }>;
};

type WizardState = {
  buyerFirstName: string;
  buyerLastName: string;
  buyerEmail: string;
  buyerPhone: string;
  recipientFirstName: string;
  recipientLastName: string;
  recipientEmail: string;
  recipientPhone: string;
  packCount: number;
  instrumentSlug: GiftInstrumentSlug | "";
  personalMessage: string;
  deliveryMode: "email" | "pickup" | "";
};

const inputClass =
  "w-full min-w-0 max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand)]/20";

const STEP_LABELS = [
  "Tuoi dati",
  "Chi regali",
  "Pacchetti",
  "Messaggio",
  "Anteprima",
  "Consegna",
  "Pagamento",
];

function formatEuro(cents: number) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

const initialState: WizardState = {
  buyerFirstName: "",
  buyerLastName: "",
  buyerEmail: "",
  buyerPhone: "",
  recipientFirstName: "",
  recipientLastName: "",
  recipientEmail: "",
  recipientPhone: "",
  packCount: 1,
  instrumentSlug: "",
  personalMessage: "",
  deliveryMode: "",
};

export function GiftWizard() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<WizardState>(initialState);
  const [pricing, setPricing] = useState<PricingInfo | null>(null);
  const [loadingPricing, setLoadingPricing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [payLoading, setPayLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/regalo-musica/quota-2027");
        const json = (await res.json()) as PricingInfo & {
          success?: boolean;
        };
        if (!cancelled && res.ok && json.success !== false) {
          setPricing(json);
          setData((prev) =>
            prev.instrumentSlug
              ? prev
              : {
                  ...prev,
                  instrumentSlug: (json.instruments?.[0]?.slug ??
                    "") as GiftInstrumentSlug,
                },
          );
        }
      } catch {
        if (!cancelled) setError("Impossibile caricare prezzi e strumenti.");
      } finally {
        if (!cancelled) setLoadingPricing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const totals = useMemo(() => {
    if (!pricing) return null;
    const packs = data.packCount * pricing.packCents;
    return {
      quota: pricing.quotaCents,
      packs,
      total: pricing.quotaCents + packs,
      lessons: data.packCount * pricing.packHours,
    };
  }, [data.packCount, pricing]);

  const patch = useCallback((partial: Partial<WizardState>) => {
    setData((prev) => ({ ...prev, ...partial }));
    setError(null);
  }, []);

  const validateStep = useCallback((): string | null => {
    if (step === 0) {
      if (!data.buyerFirstName || !data.buyerLastName) return "Nome e cognome obbligatori.";
      if (!data.buyerEmail.includes("@")) return "Email non valida.";
      if (data.buyerPhone.length < 8) return "Telefono non valido.";
    }
    if (step === 1) {
      if (!data.recipientFirstName || !data.recipientLastName) {
        return "Nome e cognome del destinatario obbligatori.";
      }
      if (!data.recipientEmail.includes("@")) return "Email destinatario non valida.";
      if (data.recipientPhone.length < 8) return "Telefono destinatario non valido.";
    }
    if (step === 2) {
      if (!data.instrumentSlug) return "Scegli uno strumento.";
      if (!pricing || data.packCount < 1 || data.packCount > pricing.maxPacks) {
        return "Numero pacchetti non valido.";
      }
    }
    if (step === 5) {
      if (data.deliveryMode !== "email" && data.deliveryMode !== "pickup") {
        return "Scegli come consegnare il buono.";
      }
    }
    return null;
  }, [data, pricing, step]);

  const loadPreview = useCallback(async () => {
    if (!pricing || !data.instrumentSlug) return;
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/regalo-musica/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          packCount: data.packCount,
          instrumentSlug: data.instrumentSlug,
          personalMessage: data.personalMessage,
          deliveryMode: data.deliveryMode === "pickup" ? "pickup" : "email",
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        imageBase64?: string;
        message?: string;
      };
      if (!res.ok || !json.success || !json.imageBase64) {
        setError(json.message || "Anteprima non disponibile.");
        return;
      }
      setPreviewUrl(`data:image/jpeg;base64,${json.imageBase64}`);
    } catch {
      setError("Errore durante l'anteprima.");
    } finally {
      setPreviewLoading(false);
    }
  }, [data, pricing]);

  const goNext = useCallback(async () => {
    const stepError = validateStep();
    if (stepError) {
      setError(stepError);
      return;
    }
    if (step === 3) {
      setStep(4);
      await loadPreview();
      return;
    }
    setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }, [loadPreview, step, validateStep]);

  const goBack = () => {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };

  const startPayment = async () => {
    const stepError = validateStep();
    if (stepError) {
      setError(stepError);
      return;
    }
    if (data.deliveryMode !== "email" && data.deliveryMode !== "pickup") {
      setError("Scegli la consegna del buono.");
      return;
    }
    setPayLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/regalo-musica/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...data,
          deliveryMode: data.deliveryMode,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        paymentUrl?: string;
        message?: string;
      };
      if (!res.ok || !json.success || !json.paymentUrl) {
        setError(json.message || "Pagamento non avviato.");
        return;
      }
      window.location.href = json.paymentUrl;
    } catch {
      setError("Errore di rete. Riprova.");
    } finally {
      setPayLoading(false);
    }
  };

  if (loadingPricing) {
    return (
      <p className="text-center text-sm text-neutral-600">Caricamento…</p>
    );
  }

  return (
    <div className="mx-auto flex min-w-0 max-w-lg flex-col gap-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-neutral-600">
        {STEP_LABELS.map((label, index) => (
          <span
            key={label}
            className={`rounded-full px-2 py-0.5 ${
              index === step
                ? "bg-[var(--brand)] text-white"
                : index < step
                  ? "bg-neutral-200 text-neutral-800"
                  : "bg-neutral-100"
            }`}
          >
            {index + 1}. {label}
          </span>
        ))}
      </div>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      {step === 0 ? (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-semibold text-[var(--brand)]">
            I tuoi dati
          </legend>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              className={inputClass}
              placeholder="Nome"
              value={data.buyerFirstName}
              onChange={(e) => patch({ buyerFirstName: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder="Cognome"
              value={data.buyerLastName}
              onChange={(e) => patch({ buyerLastName: e.target.value })}
            />
          </div>
          <input
            className={inputClass}
            type="email"
            placeholder="Email"
            value={data.buyerEmail}
            onChange={(e) => patch({ buyerEmail: e.target.value })}
          />
          <input
            className={inputClass}
            type="tel"
            placeholder="Telefono"
            value={data.buyerPhone}
            onChange={(e) => patch({ buyerPhone: e.target.value })}
          />
        </fieldset>
      ) : null}

      {step === 1 ? (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-semibold text-[var(--brand)]">
            Chi riceve il regalo
          </legend>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              className={inputClass}
              placeholder="Nome"
              value={data.recipientFirstName}
              onChange={(e) => patch({ recipientFirstName: e.target.value })}
            />
            <input
              className={inputClass}
              placeholder="Cognome"
              value={data.recipientLastName}
              onChange={(e) => patch({ recipientLastName: e.target.value })}
            />
          </div>
          <input
            className={inputClass}
            type="email"
            placeholder="Email destinatario"
            value={data.recipientEmail}
            onChange={(e) => patch({ recipientEmail: e.target.value })}
          />
          <input
            className={inputClass}
            type="tel"
            placeholder="Telefono destinatario"
            value={data.recipientPhone}
            onChange={(e) => patch({ recipientPhone: e.target.value })}
          />
          {data.recipientEmail &&
          data.buyerEmail &&
          data.recipientEmail === data.buyerEmail ? (
            <p className="text-xs text-amber-800">
              Stai usando la stessa email: il buono via email arriverà comunque a te, non al destinatario.
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {step === 2 && pricing ? (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="text-sm font-semibold text-[var(--brand)]">
            Pacchetti e strumento
          </legend>
          <label className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
            <span className="shrink-0">Pacchetti da {pricing.packHours} ore</span>
            <select
              className={inputClass}
              value={data.packCount}
              onChange={(e) => patch({ packCount: Number(e.target.value) })}
            >
              {Array.from({ length: pricing.maxPacks }, (_, i) => i + 1).map(
                (n) => (
                  <option key={n} value={n}>
                    {n} — {formatEuro(n * pricing.packCents)}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-sm">
            Strumento sul buono
            <select
              className={inputClass}
              value={data.instrumentSlug}
              onChange={(e) =>
                patch({ instrumentSlug: e.target.value as GiftInstrumentSlug })
              }
            >
              {pricing.instruments.map((inst) => (
                <option key={inst.slug} value={inst.slug}>
                  {inst.label}
                </option>
              ))}
            </select>
          </label>
          {totals ? (
            <p className="text-sm text-neutral-700">
              Sul buono: <strong>{totals.lessons} lezioni</strong> — quota {pricing.fiscalYear}{" "}
              {formatEuro(totals.quota)} + pacchetti {formatEuro(totals.packs)} ={" "}
              <strong>{formatEuro(totals.total)}</strong>
            </p>
          ) : null}
        </fieldset>
      ) : null}

      {step === 3 ? (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-semibold text-[var(--brand)]">
            Messaggio (facoltativo)
          </legend>
          <textarea
            className={`${inputClass} min-h-28 resize-y`}
            maxLength={280}
            placeholder="Auguri di Natale…"
            value={data.personalMessage}
            onChange={(e) => patch({ personalMessage: e.target.value })}
          />
          <p className="text-xs text-neutral-500">{data.personalMessage.length}/280</p>
        </fieldset>
      ) : null}

      {step === 4 ? (
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-sm text-neutral-700">
            Anteprima con filigrana. Se ti piace, conferma e scegli come consegnarlo.
          </p>
          {previewLoading ? (
            <p className="text-sm text-neutral-600">Generazione anteprima…</p>
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt="Anteprima buono regalo"
              className="max-h-[420px] w-full max-w-full rounded-lg border object-contain"
            />
          ) : (
            <button
              type="button"
              className="btn-brand text-white"
              onClick={() => void loadPreview()}
            >
              Rigenera anteprima
            </button>
          )}
          <p className="text-xs text-neutral-500">
            Se ritiri in sede, stampiamo noi sulla pergamena con il template dedicato.
          </p>
        </div>
      ) : null}

      {step === 5 ? (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="text-sm font-semibold text-[var(--brand)]">
            Come consegnare il buono
          </legend>
          <label className="flex min-w-0 cursor-pointer gap-2 rounded-lg border p-3">
            <input
              type="radio"
              name="delivery"
              checked={data.deliveryMode === "pickup"}
              onChange={() => patch({ deliveryMode: "pickup" })}
            />
            <span className="text-sm">
              <strong>Ritiro in sede</strong> — stampa su pergamena MusicPro
            </span>
          </label>
          <label className="flex min-w-0 cursor-pointer gap-2 rounded-lg border p-3">
            <input
              type="radio"
              name="delivery"
              checked={data.deliveryMode === "email"}
              onChange={() => patch({ deliveryMode: "email" })}
            />
            <span className="text-sm">
              <strong>Ricevilo via email</strong> — all&apos;indirizzo{" "}
              <strong>tuo</strong>, per regalarlo quando vuoi (non spediamo al beneficiario).
            </span>
          </label>
        </fieldset>
      ) : null}

      {step === 6 && totals && pricing ? (
        <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm">
          <p className="font-semibold text-[var(--brand)]">Riepilogo pagamento</p>
          <ul className="space-y-1 text-neutral-800">
            <li>Quota associativa {pricing.fiscalYear}: {formatEuro(totals.quota)}</li>
            <li>
              {data.packCount} pacchetto/i da {pricing.packHours}h: {formatEuro(totals.packs)}
            </li>
            <li className="font-semibold">Totale: {formatEuro(totals.total)}</li>
          </ul>
          <p className="text-xs text-neutral-600">
            Pagamento sicuro con carta (Nexi). Dopo il pagamento ricevi conferma via email.
          </p>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-wrap gap-2">
        {step > 0 ? (
          <button
            type="button"
            className="rounded-lg border border-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand)]"
            onClick={goBack}
          >
            Indietro
          </button>
        ) : null}
        {step < STEP_LABELS.length - 1 ? (
          <button
            type="button"
            className="btn-brand flex-1 text-white"
            onClick={() => void goNext()}
          >
            Continua
          </button>
        ) : (
          <button
            type="button"
            className="btn-brand flex-1 text-white"
            disabled={payLoading}
            onClick={() => void startPayment()}
          >
            {payLoading ? "Reindirizzamento…" : "Paga con carta"}
          </button>
        )}
      </div>
    </div>
  );
}