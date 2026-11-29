"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { setTeacherWeeklyScheduleEmail } from "@musicpro/database";

import { createClient } from "@/lib/supabase/client";

export function TeacherWeeklyScheduleEmailToggle({
  initialEnabled,
}: {
  initialEnabled: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle() {
    const next = !enabled;
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const result = await setTeacherWeeklyScheduleEmail(supabase, next);
    setBusy(false);

    if (!result.success) {
      setError(result.errorMessage ?? "Aggiornamento non riuscito.");
      return;
    }

    setEnabled(next);
    router.refresh();
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-neutral-800">
            Orario settimanale via email
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            La domenica alle 17 ricevi l&apos;email con il PDF del planning della
            settimana entrante (allegato OrarioSettimanale.pdf).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Ricevi orario settimanale via email"
          disabled={busy}
          onClick={() => void handleToggle()}
          className={`relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
            enabled ? "bg-[var(--brand)]" : "bg-neutral-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
              enabled ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
      {error ? <p className="mt-2 text-sm text-red-700">{error}</p> : null}
    </div>
  );
}