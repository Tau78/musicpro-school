"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import {
  giftDeliveryModeLabel,
  type GiftDeliveryMode,
} from "@/lib/regalo-musica/delivery-mode";
import type { GiftOrderAdminDto } from "@/lib/regalo-musica/gift-order-admin-map";

const DELIVERY_MODES: GiftDeliveryMode[] = [
  "musicpro_print",
  "buyer_print",
  "email_recipient",
];

const fieldClass =
  "min-w-0 max-w-full rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-xs focus:border-[var(--brand)] focus:outline-none focus:ring-1 focus:ring-[var(--brand)]";

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("it-IT", {
    timeZone: "Europe/Rome",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const pick = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
}

function SentBadge({ sentAt, label }: { sentAt: string | null; label: string }) {
  const sent = Boolean(sentAt);
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset ${
        sent
          ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
          : "bg-neutral-100 text-neutral-600 ring-neutral-200"
      }`}
      title={sent ? formatWhen(sentAt) : undefined}
    >
      {label}: {sent ? "sì" : "no"}
    </span>
  );
}

export function GiftOrdersAdmin() {
  const [orders, setOrders] = useState<GiftOrderAdminDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/regalo-musica/orders");
      const json = (await res.json()) as {
        success: boolean;
        message?: string;
        orders?: GiftOrderAdminDto[];
      };
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Caricamento fallito.");
      }
      setOrders(json.orders ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore di rete.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function patchOrder(
    id: string,
    body: Record<string, string | null>,
  ): Promise<void> {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/regalo-musica/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        success: boolean;
        message?: string;
        order?: GiftOrderAdminDto;
      };
      if (!res.ok || !json.success || !json.order) {
        throw new Error(json.message || "Salvataggio fallito.");
      }
      setOrders((prev) =>
        prev.map((row) => (row.id === id ? json.order! : row)),
      );
      setMessage("Aggiornato.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operazione fallita.");
    } finally {
      setBusyId(null);
    }
  }

  async function postAction(id: string, path: string): Promise<void> {
    setBusyId(id);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch(path, { method: "POST" });
      const json = (await res.json()) as {
        success: boolean;
        message?: string;
      };
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Invio fallito.");
      }
      setMessage("Email inviata.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invio fallito.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <p className="text-sm text-neutral-600">Caricamento ordini regalo…</p>
    );
  }

  return (
    <div className="min-w-0 max-w-full space-y-3">
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      {orders.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-white px-4 py-8 text-center text-sm text-neutral-600">
          Nessun ordine regalo pagato.
        </p>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-xl border border-neutral-200 bg-white">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600">
                <th className="px-3 py-2 font-medium">Codice</th>
                <th className="px-3 py-2 font-medium">Pagato</th>
                <th className="px-3 py-2 font-medium">Acquirente</th>
                <th className="px-3 py-2 font-medium">Beneficiario</th>
                <th className="px-3 py-2 font-medium">Consegna</th>
                <th className="px-3 py-2 font-medium">Stato email</th>
                <th className="px-3 py-2 font-medium">Ricevute</th>
                <th className="px-3 py-2 font-medium">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {orders.map((row) => {
                const disabled = busyId === row.id;
                return (
                  <tr key={row.id} className="align-top text-neutral-800">
                    <td className="px-3 py-2 font-mono text-[11px]">
                      {row.voucher_code}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      {formatWhen(row.paid_at)}
                    </td>
                    <td className="max-w-[140px] px-3 py-2">
                      <p className="truncate font-medium">{row.buyer_name}</p>
                      <p className="truncate text-neutral-500">
                        {row.buyer_email}
                      </p>
                    </td>
                    <td className="max-w-[140px] px-3 py-2">
                      <p className="truncate font-medium">
                        {row.recipient_name}
                      </p>
                      <p className="truncate text-neutral-500">
                        {row.recipient_email}
                      </p>
                      <Link
                        href={`/admin/associati/${row.beneficiary_member_id}`}
                        className="text-[11px] text-[var(--brand)] underline"
                      >
                        Scheda
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        className={fieldClass}
                        disabled={disabled}
                        value={row.delivery_mode}
                        onChange={(e) => {
                          void patchOrder(row.id, {
                            delivery_mode: e.target.value,
                          });
                        }}
                        aria-label={`Consegna ${row.voucher_code}`}
                      >
                        {DELIVERY_MODES.map((mode) => (
                          <option key={mode} value={mode}>
                            {giftDeliveryModeLabel(mode)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="datetime-local"
                        className={`${fieldClass} mt-1 w-full`}
                        disabled={disabled}
                        defaultValue={toDatetimeLocalValue(
                          row.beneficiary_notify_scheduled_at,
                        )}
                        key={`${row.id}-${row.beneficiary_notify_scheduled_at ?? ""}`}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          const next = v
                            ? new Date(v).toISOString()
                            : null;
                          const prev = row.beneficiary_notify_scheduled_at;
                          if (next === prev || (!next && !prev)) return;
                          void patchOrder(row.id, {
                            beneficiary_notify_scheduled_at: next,
                          });
                        }}
                        aria-label={`Data email beneficiario ${row.voucher_code}`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex min-w-0 flex-col gap-1">
                        <SentBadge
                          sentAt={row.buyer_email_sent_at}
                          label="Acquirente"
                        />
                        <SentBadge
                          sentAt={row.staff_email_sent_at}
                          label="Segreteria"
                        />
                        <SentBadge
                          sentAt={row.beneficiary_notify_sent_at}
                          label="Beneficiario"
                        />
                        {row.beneficiary_notify_error ? (
                          <span
                            className="text-[10px] text-red-700"
                            title={row.beneficiary_notify_error}
                          >
                            Errore invio
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[11px]">
                      {row.quota_fiscal_code ? (
                        <p>Quota: {row.quota_fiscal_code}</p>
                      ) : null}
                      {row.pack_fiscal_code ? (
                        <p>Pacchetti: {row.pack_fiscal_code}</p>
                      ) : null}
                      {!row.quota_fiscal_code && !row.pack_fiscal_code ? (
                        <span className="text-neutral-400">—</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex min-w-0 flex-col gap-1">
                        <button
                          type="button"
                          disabled={disabled}
                          className="rounded-lg border border-neutral-300 px-2 py-1 text-[11px] hover:bg-neutral-50 disabled:opacity-50"
                          onClick={() =>
                            void postAction(
                              row.id,
                              `/api/admin/regalo-musica/orders/${row.id}/resend-buyer`,
                            )
                          }
                        >
                          Reinvia acquirente
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          className="rounded-lg border border-neutral-300 px-2 py-1 text-[11px] hover:bg-neutral-50 disabled:opacity-50"
                          onClick={() =>
                            void postAction(
                              row.id,
                              `/api/admin/regalo-musica/orders/${row.id}/resend-staff`,
                            )
                          }
                        >
                          Reinvia segreteria
                        </button>
                        <button
                          type="button"
                          disabled={disabled}
                          className="btn-brand rounded-lg px-2 py-1 text-[11px] text-white disabled:opacity-50"
                          onClick={() =>
                            void postAction(
                              row.id,
                              `/api/admin/regalo-musica/orders/${row.id}/send-beneficiary-now`,
                            )
                          }
                        >
                          Invia beneficiario
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}