"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import type { TeacherGoogleCalendarConnection } from "@musicpro/database";

function flashNotice(code: string | null | undefined): string | null {
  if (code === "connected") {
    return "Google Calendar collegato. Le lezioni programmate sono state sincronizzate.";
  }
  if (code === "denied") {
    return "Collegamento annullato su Google.";
  }
  if (code === "unconfigured") {
    return "Collegamento non configurato sul server.";
  }
  if (code === "error") {
    return "Impossibile completare il collegamento. Riprova.";
  }
  return null;
}

export function TeacherGcalConnect({
  configured,
  initialConnection,
  gcalFlash,
}: {
  configured: boolean;
  initialConnection: TeacherGoogleCalendarConnection | null;
  gcalFlash?: string | null;
}) {
  const router = useRouter();
  const [connection, setConnection] = useState(initialConnection);
  const [busy, setBusy] = useState<"disconnect" | "sync" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() =>
    flashNotice(gcalFlash),
  );
  const [syncSummary, setSyncSummary] = useState<string | null>(null);

  const connectedLabel = useMemo(() => {
    if (!connection) return null;
    if (connection.googleEmail) return connection.googleEmail;
    return "Account Google collegato";
  }, [connection]);

  async function disconnect() {
    if (
      !window.confirm(
        "Scollegare Google Calendar? Gli eventi già creati restano sul calendario Google.",
      )
    ) {
      return;
    }
    setBusy("disconnect");
    setError(null);
    setSyncSummary(null);
    const res = await fetch("/api/lezioni/teacher-google-calendar", {
      method: "DELETE",
    });
    const body = (await res.json()) as {
      success?: boolean;
      message?: string;
    };
    setBusy(null);
    if (!res.ok || !body.success) {
      setError(body.message ?? "Impossibile scollegare.");
      return;
    }
    setConnection(null);
    setNotice(null);
    router.refresh();
  }

  async function syncNow() {
    setBusy("sync");
    setError(null);
    setSyncSummary(null);
    const res = await fetch("/api/lezioni/teacher-google-calendar", {
      method: "POST",
    });
    const body = (await res.json()) as {
      success?: boolean;
      message?: string;
      synced?: number;
      errors?: number;
    };
    setBusy(null);
    if (!res.ok || !body.success) {
      setError(body.message ?? "Sincronizzazione non riuscita.");
      return;
    }
    const synced = body.synced ?? 0;
    const errors = body.errors ?? 0;
    setSyncSummary(
      errors > 0
        ? `${synced} lezioni aggiornate, ${errors} errori.`
        : `${synced} lezioni aggiornate su Google Calendar.`,
    );
    router.refresh();
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      <p className="text-sm text-neutral-600">
        Collega il calendario <strong>primario</strong> Google: le tue lezioni
        programmate in School compaiono come eventi «Lezione: Cognome» (come sulle
        sale).
      </p>

      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {notice}
        </p>
      ) : null}
      {syncSummary ? (
        <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-800">
          {syncSummary}
        </p>
      ) : null}

      {!configured ? (
        <p className="text-sm text-neutral-600">
          Il collegamento non è ancora attivo in questo ambiente (mancano le
          credenziali OAuth Google sul server).
        </p>
      ) : connection ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-900 ring-1 ring-green-200">
            Collegato · {connectedLabel}
          </span>
          <button
            type="button"
            disabled={busy != null}
            onClick={() => void syncNow()}
            className="rounded-lg border border-[var(--brand)] bg-white px-3 py-1.5 text-sm font-medium text-[var(--brand)] hover:bg-[var(--brand)]/5 disabled:opacity-50"
          >
            {busy === "sync" ? "Sync…" : "Sincronizza ora"}
          </button>
          <button
            type="button"
            disabled={busy != null}
            onClick={() => void disconnect()}
            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            {busy === "disconnect" ? "Scollegamento…" : "Scollega"}
          </button>
        </div>
      ) : (
        <Link
          href="/api/lezioni/teacher-google-calendar/connect"
          className="inline-flex rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--brand)]/90"
        >
          Collega Google Calendar
        </Link>
      )}
    </div>
  );
}