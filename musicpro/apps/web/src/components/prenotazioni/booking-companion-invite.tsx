"use client";

import { useEffect, useRef, useState } from "react";

import { emailDomainError } from "@musicpro/database";

export type CompanionDeclaration = "all_ok" | "need_quota";

type QuotaLookup = "idle" | "checking" | "ok" | "none";

type GuestRow = {
  key: string;
  firstName: string;
  lastName: string;
  email: string;
  quota: QuotaLookup;
  memberId?: string;
};

const inputClass =
  "min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm";

function emptyRow(): GuestRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    firstName: "",
    lastName: "",
    email: "",
    quota: "idle",
  };
}

export type PayingGuestRow = {
  firstName: string;
  lastName: string;
  email: string;
};

export function BookingCompanionInvite({
  hidden,
  declaration,
  onDeclarationChange,
  inviteIds,
  onInviteIds,
  onQuotaOkCount,
  requirePayingGuestList = false,
  onPayingGuestsChange,
  onResolvedMemberIds,
}: {
  hidden: boolean;
  declaration: CompanionDeclaration;
  onDeclarationChange: (value: CompanionDeclaration) => void;
  inviteIds: string[];
  onInviteIds: (ids: string[]) => void;
  onQuotaOkCount: (count: number) => void;
  /** Musica di Insieme: elenco invitati obbligatorio per split pagamento sala. */
  requirePayingGuestList?: boolean;
  onPayingGuestsChange?: (guests: PayingGuestRow[]) => void;
  onResolvedMemberIds?: (memberIds: string[]) => void;
}) {
  const [rows, setRows] = useState<GuestRow[]>([emptyRow()]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const lookupSeq = useRef<Record<string, number>>({});
  const nameKey = rows
    .map((row) => `${row.key}:${row.firstName.trim()}:${row.lastName.trim()}`)
    .join("|");
  const quotaOkCount = rows.filter((row) => row.quota === "ok").length;

  useEffect(() => {
    onQuotaOkCount(quotaOkCount);
  }, [onQuotaOkCount, quotaOkCount]);

  useEffect(() => {
    if (!onResolvedMemberIds) return;
    const ids = rows
      .filter((row) => row.quota === "ok" && row.memberId)
      .map((row) => row.memberId as string);
    onResolvedMemberIds([...new Set(ids)]);
  }, [onResolvedMemberIds, rows]);

  useEffect(() => {
    if (!requirePayingGuestList || !onPayingGuestsChange) return;
    const guests = rows
      .map((row) => ({
        firstName: row.firstName.trim(),
        lastName: row.lastName.trim(),
        email: row.email.trim(),
      }))
      .filter(
        (row) => row.firstName || row.lastName || row.email,
      );
    onPayingGuestsChange(guests);
  }, [onPayingGuestsChange, requirePayingGuestList, rows]);

  useEffect(() => {
    if (declaration !== "need_quota") return;

    const timers = rows.map((row) => {
      const first = row.firstName.trim();
      const last = row.lastName.trim();
      const seq = (lookupSeq.current[row.key] ?? 0) + 1;
      lookupSeq.current[row.key] = seq;

      if (!first || !last) {
        setRows((prev) =>
          prev.map((item) =>
            item.key === row.key && item.quota !== "idle"
              ? { ...item, quota: "idle" }
              : item,
          ),
        );
        return null;
      }

      setRows((prev) =>
        prev.map((item) =>
          item.key === row.key && item.quota !== "checking"
            ? { ...item, quota: "checking" }
            : item,
        ),
      );

      return window.setTimeout(() => {
        void fetch(
          `/api/prenotazioni/companion-invites?firstName=${encodeURIComponent(first)}&lastName=${encodeURIComponent(last)}`,
          { credentials: "same-origin" },
        )
          .then((res) => res.json())
          .then(
            (payload: {
              quotaOk?: boolean;
              found?: boolean;
              memberId?: string;
            }) => {
            if (lookupSeq.current[row.key] !== seq) return;
            setRows((prev) =>
              prev.map((item) =>
                item.key === row.key
                  ? {
                      ...item,
                      quota: payload.quotaOk ? "ok" : "none",
                      memberId:
                        payload.found && payload.memberId
                          ? payload.memberId
                          : undefined,
                    }
                  : item,
              ),
            );
          },
          )
          .catch(() => {
            if (lookupSeq.current[row.key] !== seq) return;
            setRows((prev) =>
              prev.map((item) =>
                item.key === row.key ? { ...item, quota: "none" } : item,
              ),
            );
          });
      }, 350);
    });

    return () => {
      for (const timer of timers) {
        if (timer != null) window.clearTimeout(timer);
      }
    };
    // nameKey copre le sole variazioni nome/cognome; quota non deve retriggerare.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [declaration, nameKey]);

  if (hidden) return null;

  function updateRow(key: string, patch: Partial<GuestRow>) {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  async function handleSend() {
    setSending(true);
    setError(null);
    setSuccess(null);

    const filled = rows.filter(
      (row) => row.firstName.trim() || row.lastName.trim() || row.email.trim(),
    );
    const toSend = filled.filter((row) => row.quota !== "ok");
    const alreadyOk = filled.filter((row) => row.quota === "ok").length;

    const invalid = toSend.find(
      (row) =>
        !row.firstName.trim() ||
        !row.lastName.trim() ||
        emailDomainError(row.email),
    );
    if (invalid) {
      setSending(false);
      setError(
        emailDomainError(invalid.email) ??
          "Nome, cognome e email sono obbligatori su ogni riga compilata.",
      );
      return;
    }

    if (toSend.length === 0) {
      setSending(false);
      setSuccess(
        alreadyOk > 0
          ? alreadyOk === 1
            ? "Ok Quota: nessuna email inviata."
            : `Ok Quota per ${alreadyOk} persone: nessuna email inviata.`
          : "Compila almeno una riga.",
      );
      if (alreadyOk === 0) setError("Compila almeno una riga con nome, cognome e email.");
      return;
    }

    try {
      const res = await fetch("/api/prenotazioni/companion-invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          guests: toSend.map((row) => ({
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
          })),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        results?: Array<{ inviteId?: string }>;
      };
      if (!res.ok || payload.success === false) {
        setError(payload.message ?? "Invio non riuscito.");
        return;
      }
      const ids = (payload.results ?? [])
        .map((row) => row.inviteId)
        .filter((id): id is string => Boolean(id));
      onInviteIds([...inviteIds, ...ids]);
      setSuccess(payload.message ?? "Email inviate.");
    } catch {
      setError("Invio non riuscito.");
    } finally {
      setSending(false);
    }
  }

  const choiceCardClass = (selected: boolean) =>
    `flex min-w-0 max-w-full cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-left text-sm leading-snug text-neutral-800 touch-manipulation transition ${
      selected
        ? "border-[var(--brand)] bg-[var(--brand)]/5 shadow-sm"
        : "border-neutral-200 bg-white hover:border-neutral-300"
    }`;

  return (
    <div className="space-y-2 border-t border-neutral-100 pt-3">
      <fieldset className="min-w-0 max-w-full space-y-2">
        <legend className="mb-1 text-sm font-medium text-neutral-800">
          Chi ci sarà con te?
        </legend>
        <label className={choiceCardClass(declaration === "all_ok")}>
          <input
            type="checkbox"
            checked={declaration === "all_ok"}
            onChange={(e) => {
              if (e.target.checked) onDeclarationChange("all_ok");
            }}
            className="mt-0.5 size-4 shrink-0 rounded border-neutral-300 text-[var(--brand)]"
          />
          <span>
            Sono al corrente che tutti quelli che farò entrare nella struttura
            assieme a me debbano essere iscritti ed in regola con la Quota
            Associativa.
          </span>
        </label>
        <label className={choiceCardClass(declaration === "need_quota")}>
          <input
            type="checkbox"
            checked={declaration === "need_quota"}
            onChange={(e) => {
              if (e.target.checked) onDeclarationChange("need_quota");
            }}
            className="mt-0.5 size-4 shrink-0 rounded border-neutral-300 text-[var(--brand)]"
          />
          <span>
            Uno o più di quelli che farò entrare con me devono iscriversi o
            versare la quota associativa.
          </span>
        </label>
      </fieldset>

      {requirePayingGuestList && (
        <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/80 p-3">
          <p className="text-sm font-medium text-neutral-900">
            Invitati che pagano la quota sala
          </p>
          <p className="text-xs text-neutral-600">
            Almeno una riga con nome, cognome e email.
          </p>
          {rows.map((row) => (
            <div
              key={`pay-${row.key}`}
              className="flex flex-wrap items-center gap-1.5"
            >
              <input
                type="text"
                value={row.firstName}
                onChange={(e) => updateRow(row.key, { firstName: e.target.value })}
                placeholder="Nome"
                autoComplete="given-name"
                className={inputClass}
              />
              <input
                type="text"
                value={row.lastName}
                onChange={(e) => updateRow(row.key, { lastName: e.target.value })}
                placeholder="Cognome"
                autoComplete="family-name"
                className={inputClass}
              />
              <input
                type="email"
                value={row.email}
                onChange={(e) => updateRow(row.key, { email: e.target.value })}
                placeholder="Email"
                autoComplete="email"
                className={`${inputClass} min-w-[10rem] sm:flex-[1.4]`}
              />
            </div>
          ))}
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, emptyRow()])}
            className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-sm font-medium text-neutral-700 hover:bg-white"
          >
            + Invitato
          </button>
        </div>
      )}

      {declaration === "need_quota" && !requirePayingGuestList && (
        <div className="space-y-2">
          {rows.map((row) => (
            <div
              key={row.key}
              className="flex flex-wrap items-center gap-1.5"
            >
              <input
                type="text"
                value={row.firstName}
                onChange={(e) => updateRow(row.key, { firstName: e.target.value })}
                placeholder="Nome"
                autoComplete="given-name"
                className={inputClass}
              />
              <input
                type="text"
                value={row.lastName}
                onChange={(e) => updateRow(row.key, { lastName: e.target.value })}
                placeholder="Cognome"
                autoComplete="family-name"
                className={inputClass}
              />
              <input
                type="email"
                value={row.email}
                onChange={(e) => updateRow(row.key, { email: e.target.value })}
                placeholder="Email"
                autoComplete="email"
                disabled={row.quota === "ok"}
                className={`${inputClass} min-w-[10rem] sm:flex-[1.4] disabled:bg-neutral-50`}
              />
              {row.quota === "ok" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                  <span aria-hidden>✓</span>
                  Ok Quota
                </span>
              ) : row.quota === "checking" ? (
                <span className="shrink-0 text-xs text-neutral-400">…</span>
              ) : null}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, emptyRow()])}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              +
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend()}
              className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--brand)]/90 disabled:opacity-60"
            >
              {sending ? "Invio…" : "Invia"}
            </button>
            <p className="text-xs text-neutral-500">
              {inviteIds.length === 0 && quotaOkCount === 0
                ? "Senza INVIA o Ok Quota, alla conferma torna «tutti in regola»."
                : "La prenotazione non si blocca dopo l'invio."}
            </p>
          </div>
          {error && <p className="text-xs text-red-700">{error}</p>}
          {success && <p className="text-xs text-green-700">{success}</p>}
        </div>
      )}
    </div>
  );
}
