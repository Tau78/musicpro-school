"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  type CreditPackage,
  type CreditPackageInput,
  createCreditPackage,
  deleteCreditPackage,
  updateCreditPackage,
} from "@musicpro/database";

import {
  type CreditPriceDriver,
  creditsFromDisplayDiscount,
  displayDiscountPercent,
  formatDiscountInput,
  parseDiscountDraft,
  roundCents,
} from "@/components/admin/credit-package-discount";
import {
  FieldLabel,
  ToggleRow,
  settingsInputClass,
} from "@/components/admin/settings-chrome";
import { createClient } from "@/lib/supabase/client";

interface CreditPackageFormProps {
  creditPackage?: CreditPackage;
  canDelete?: boolean;
}

const amountInputClass = `${settingsInputClass} w-full min-w-0 max-w-full`;

function emptyCreditPackageInput(): CreditPackageInput {
  return {
    name: "",
    credits: 10,
    priceEur: 0,
    description: null,
    enabled: true,
    sortOrder: 0,
    annualQuantity: 0,
  };
}

function creditPackageToInput(
  creditPackage: CreditPackage,
): CreditPackageInput {
  return {
    name: creditPackage.name,
    credits: creditPackage.credits,
    priceEur: creditPackage.priceEur,
    description: creditPackage.description,
    enabled: creditPackage.enabled,
    sortOrder: creditPackage.sortOrder,
    annualQuantity: creditPackage.annualQuantity,
  };
}

function parseAmount(raw: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 0;
  return roundCents(parsed);
}

export function CreditPackageForm({
  creditPackage,
  canDelete = false,
}: CreditPackageFormProps) {
  const router = useRouter();
  const supabase = createClient();
  const isEdit = Boolean(creditPackage);

  const [form, setForm] = useState<CreditPackageInput>(
    creditPackage
      ? creditPackageToInput(creditPackage)
      : emptyCreditPackageInput(),
  );
  const [discountDriver, setDiscountDriver] = useState<CreditPriceDriver>(
    "credits",
  );
  const [discountText, setDiscountText] = useState(() => {
    const initial = creditPackage
      ? creditPackageToInput(creditPackage)
      : emptyCreditPackageInput();
    return formatDiscountInput(
      displayDiscountPercent(initial.priceEur, initial.credits),
    );
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function updateField<K extends keyof CreditPackageInput>(
    key: K,
    value: CreditPackageInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleCreditsChange(raw: string) {
    const credits = parseAmount(raw);
    setDiscountDriver("credits");
    setForm((prev) => ({ ...prev, credits }));
    setDiscountText(
      formatDiscountInput(displayDiscountPercent(form.priceEur, credits)),
    );
  }

  function handlePriceChange(raw: string) {
    const priceEur = parseAmount(raw);
    if (discountDriver === "discount") {
      const discount = parseDiscountDraft(discountText);
      const credits =
        discount == null
          ? null
          : creditsFromDisplayDiscount(priceEur, discount);
      setForm((prev) => ({
        ...prev,
        priceEur,
        ...(credits == null ? {} : { credits }),
      }));
      return;
    }
    setForm((prev) => ({ ...prev, priceEur }));
    setDiscountText(
      formatDiscountInput(displayDiscountPercent(priceEur, form.credits)),
    );
  }

  function handleDiscountChange(raw: string) {
    setDiscountDriver("discount");
    setDiscountText(raw);
    const discount = parseDiscountDraft(raw);
    if (discount == null) return;
    const credits = creditsFromDisplayDiscount(form.priceEur, discount);
    if (credits == null) return;
    setForm((prev) => ({ ...prev, credits }));
  }

  function handleDiscountBlur() {
    if (discountDriver !== "discount") return;
    setDiscountText(formatDiscountInput(parseDiscountDraft(discountText)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    if (!form.name.trim()) {
      setError("Il nome è obbligatorio.");
      setSaving(false);
      return;
    }

    if (form.credits <= 0) {
      setError("I crediti devono essere maggiori di zero.");
      setSaving(false);
      return;
    }

    if (form.priceEur < 0) {
      setError("Il prezzo non può essere negativo.");
      setSaving(false);
      return;
    }

    if (!Number.isInteger(form.annualQuantity) || form.annualQuantity < 0) {
      setError("I pezzi per anno sono un numero intero, zero o più.");
      setSaving(false);
      return;
    }

    if (discountDriver === "discount") {
      const discount = parseDiscountDraft(discountText);
      if (discount != null && roundCents(discount) >= 100) {
        setError("Lo sconto deve essere inferiore al 100%.");
        setSaving(false);
        return;
      }
    }

    const result = isEdit
      ? await updateCreditPackage(supabase, creditPackage!.id, form)
      : await createCreditPackage(supabase, form);

    setSaving(false);

    if (!result.success) {
      setError(result.errorMessage ?? "Errore durante il salvataggio.");
      return;
    }

    setSuccess(isEdit ? "Pacchetto aggiornato." : "Pacchetto creato.");

    if (!isEdit && result.id) {
      router.push(`/admin/shop/${result.id}`);
      router.refresh();
    } else {
      router.refresh();
    }
  }

  async function handleDelete() {
    if (!creditPackage) return;

    setDeleting(true);
    setError(null);

    const result = await deleteCreditPackage(supabase, creditPackage.id);
    setDeleting(false);

    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile eliminare il pacchetto.");
      setShowDeleteConfirm(false);
      return;
    }

    router.push("/admin/shop");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {success}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <FieldLabel>Nome</FieldLabel>
          <input
            required
            value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            className={settingsInputClass}
          />
        </label>
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-3">
          <label className="block min-w-0 max-w-full">
            <FieldLabel>Crediti</FieldLabel>
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              value={form.credits}
              onChange={(e) => handleCreditsChange(e.target.value)}
              className={amountInputClass}
            />
          </label>
          <label className="block min-w-0 max-w-full">
            <FieldLabel>Prezzo (€)</FieldLabel>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={form.priceEur}
              onChange={(e) => handlePriceChange(e.target.value)}
              className={amountInputClass}
            />
          </label>
          <label className="block min-w-0 max-w-full">
            <FieldLabel>% sconto</FieldLabel>
            <input
              type="number"
              step="0.01"
              value={discountText}
              title="Si calcola da euro e crediti. Con euro e %, si aggiornano i crediti."
              onChange={(e) => handleDiscountChange(e.target.value)}
              onBlur={handleDiscountBlur}
              className={amountInputClass}
            />
          </label>
        </div>
        <label className="block min-w-0 max-w-full">
          <FieldLabel>Pezzi per anno</FieldLabel>
          <input
            type="number"
            min={0}
            step={1}
            required
            value={form.annualQuantity}
            onChange={(e) =>
              updateField("annualQuantity", Number(e.target.value))
            }
            className={amountInputClass}
          />
        </label>
        <label className="block min-w-0 max-w-full">
          <FieldLabel>Ordine</FieldLabel>
          <input
            type="number"
            value={form.sortOrder}
            onChange={(e) =>
              updateField("sortOrder", Number(e.target.value) || 0)
            }
            className={settingsInputClass}
          />
        </label>
        {isEdit && creditPackage ? (
          <p className="text-sm text-neutral-600 sm:col-span-2">
            Anno {creditPackage.stockYear}: venduti {creditPackage.stockSold},{" "}
            rimasti {creditPackage.annualQuantity - creditPackage.stockSold}. Il
            1° gennaio i venduti tornano a zero e si ricaricano i pezzi per anno.
          </p>
        ) : (
          <p className="text-sm text-neutral-600 sm:col-span-2">
            Il 1° gennaio i pezzi in vendita tornano a questo numero.
          </p>
        )}
        <label className="block sm:col-span-2">
          <FieldLabel>Descrizione</FieldLabel>
          <textarea
            rows={3}
            value={form.description ?? ""}
            onChange={(e) =>
              updateField("description", e.target.value || null)
            }
            className={settingsInputClass}
          />
        </label>
        <div className="sm:col-span-2">
          <ToggleRow
            label="Attivo"
            checked={form.enabled}
            onChange={(checked) => updateField("enabled", checked)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[var(--brand)] px-6 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-50"
          >
            {saving
              ? "Salvataggio…"
              : isEdit
                ? "Salva modifiche"
                : "Crea pacchetto"}
          </button>
          <button
            type="button"
            onClick={() => router.push("/admin/shop")}
            className="rounded-lg border border-neutral-300 px-6 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            Annulla
          </button>
        </div>

        {isEdit && canDelete ? (
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="rounded-lg border border-red-300 px-6 py-2 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Elimina
          </button>
        ) : null}
      </div>

      {showDeleteConfirm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
            <h3 className="text-lg font-semibold text-neutral-900">
              Conferma eliminazione
            </h3>
            <p className="mt-2 text-sm text-neutral-600">
              Eliminare definitivamente{" "}
              <strong>{creditPackage?.name}</strong>? Questa azione non può
              essere annullata.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Eliminazione…" : "Elimina"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
