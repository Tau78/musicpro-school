"use client";

import { useState } from "react";

export type InvitedAssociateSummary = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
};

const inputClass =
  "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)] disabled:bg-neutral-50 disabled:text-neutral-500";

export function AssociateEnrollmentInviteForm({
  onInvited,
  accessToken,
}: {
  onInvited: (member: InvitedAssociateSummary) => void;
  /** App mobile: Bearer verso API web. */
  accessToken?: string | null;
}) {
  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFeedback(null);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/lezioni/associate-enrollment-invite", {
        method: "POST",
        headers,
        credentials: accessToken ? "omit" : "same-origin",
        body: JSON.stringify({ nome, cognome, email }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        memberId?: string;
        firstName?: string;
        lastName?: string;
        emailSent?: boolean;
        emailError?: string | null;
        warning?: string | null;
      };

      if (!res.ok || !data.success || !data.memberId) {
        setError(data.message || "Invio non riuscito.");
        return;
      }

      onInvited({
        id: data.memberId,
        firstName: data.firstName || nome.trim(),
        lastName: data.lastName || cognome.trim(),
        email: email.trim() || null,
      });

      const sent = data.emailSent
        ? "Email inviata."
        : `Email non inviata${data.emailError ? ` (${data.emailError})` : ""}.`;
      const warn = data.warning ? ` ${data.warning}` : "";
      setFeedback(
        `${sent} Puoi selezionare l'allievo in bozza; il corso si conferma dopo modulo e quota.${warn}`,
      );
      setNome("");
      setCognome("");
      setEmail("");
    } catch {
      setError("Errore di rete. Riprova.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50/80 p-3">
      <p className="text-sm font-medium text-neutral-800">
        Allievo non in rubrica?
      </p>
      <p className="mt-0.5 text-xs text-neutral-600">
        Nome, cognome ed email: invio link precompilato (24 ore) per iscrizione e
        quota.
      </p>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-3 grid gap-2 sm:grid-cols-2 sm:items-end"
      >
        <label className="block text-sm">
          <span className="mb-1 block text-neutral-600">Nome</span>
          <input
            className={inputClass}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            autoComplete="given-name"
            required
            disabled={busy}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-neutral-600">Cognome</span>
          <input
            className={inputClass}
            value={cognome}
            onChange={(e) => setCognome(e.target.value)}
            autoComplete="family-name"
            required
            disabled={busy}
          />
        </label>
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1 block text-neutral-600">Email</span>
          <input
            type="email"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            disabled={busy}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="sm:col-span-2 inline-flex h-10 items-center justify-center rounded-lg bg-[var(--brand)] px-4 text-sm font-semibold uppercase tracking-wide text-white hover:opacity-90 disabled:opacity-60"
        >
          {busy ? "Invio…" : "Invia"}
        </button>
      </form>
      {error ? (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {feedback ? (
        <p className="mt-2 text-sm text-emerald-800" role="status">
          {feedback}
        </p>
      ) : null}
    </div>
  );
}