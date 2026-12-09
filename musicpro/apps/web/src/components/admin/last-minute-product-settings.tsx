"use client";

import { useEffect, useState } from "react";

import {
  DEFAULT_LAST_MINUTE_PRODUCT_SETTINGS,
  getLastMinuteProductSettings,
  type LastMinuteProductSettings,
  upsertLastMinuteProductSettings,
} from "@musicpro/database";

import { createClient } from "@/lib/supabase/client";

export function LastMinuteProductSettingsPanel() {
  const supabase = createClient();
  const [settings, setSettings] = useState<LastMinuteProductSettings>(
    DEFAULT_LAST_MINUTE_PRODUCT_SETTINGS,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getLastMinuteProductSettings(supabase)
      .then((data) => {
        if (!cancelled) setSettings(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Caricamento fallito.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function handleSave() {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await upsertLastMinuteProductSettings(supabase, settings);
      setMessage("Impostazioni salvate.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Salvataggio fallito.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-xs text-neutral-500">Caricamento impostazioni…</p>;
  }

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-3 space-y-2">
      <h2 className="text-sm font-semibold text-neutral-900">Regole prodotto</h2>
      <p className="text-[11px] text-neutral-500 leading-snug">
        Percentuali sconto (giorno Roma slot), cooldown dopo acquisto LM, limiti chip in
        prenotazioni.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(
          [
            ["discountTodayPercent", "Oggi / stasera %"],
            ["discountTomorrowPercent", "Domani %"],
            ["discountLaterPercent", "Entro 48h %"],
            ["cooldownDays", "Cooldown giorni"],
            ["chipMaxTonight", "Max chip stasera"],
            ["chipMaxUpcoming", "Max chip dopo"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex flex-col gap-0.5 text-[11px]">
            <span className="text-neutral-600">{label}</span>
            <input
              type="number"
              min={key.includes("Percent") ? 0 : 1}
              max={key.includes("Percent") ? 90 : 24}
              className="rounded border border-neutral-200 px-2 py-1 text-xs"
              value={settings[key]}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  [key]: Number(e.target.value),
                }))
              }
            />
          </label>
        ))}
      </div>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      {message ? <p className="text-xs text-green-800">{message}</p> : null}
      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSave()}
        className="btn-brand rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
      >
        {saving ? "Salvo…" : "Salva regole"}
      </button>
    </div>
  );
}