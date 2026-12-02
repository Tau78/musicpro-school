"use client";

import { useState } from "react";

export function PrepaidPackPayButton({
  enrollmentId,
  compact = false,
}: {
  enrollmentId: string;
  compact?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/lezioni/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enrollmentId, allowPrepaid: true }),
      });
      const data = (await response.json()) as {
        success?: boolean;
        url?: string;
        message?: string;
      };
      if (!response.ok || !data.url) {
        throw new Error(data.message ?? "Impossibile avviare il pagamento.");
      }
      window.location.href = data.url;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Impossibile avviare il pagamento.",
      );
      setLoading(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col items-stretch gap-1 sm:items-end">
      {error ? (
        <p className="text-xs text-red-700 sm:max-w-[14rem] sm:text-right">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={loading}
        onClick={() => void handlePay()}
        className={`btn-brand shrink-0 rounded-lg font-medium text-white disabled:opacity-60 ${
          compact ? "w-full px-3 py-1.5 text-xs" : "px-3 py-1.5 text-xs"
        }`}
      >
        {loading ? "…" : "Acquista il prossimo pacchetto"}
      </button>
    </div>
  );
}