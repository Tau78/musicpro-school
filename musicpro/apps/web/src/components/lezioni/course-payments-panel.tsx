"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  formatEuro,
  listCoursePayments,
  type CoursePaymentRow,
  type LessonPackPaymentMethod,
} from "@musicpro/database";

import { issueAndEmailReceiptCopy } from "@/lib/lezioni/issue-receipt-copy";
import { createClient } from "@/lib/supabase/client";

function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

function formatDateTimeIt(iso: string): string {
  return new Date(iso).toLocaleString("it-IT", {
    timeZone: "Europe/Rome",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function paymentMethodLabel(method: LessonPackPaymentMethod): string {
  if (method === "stripe" || method === "nexi") return "Nexi";
  if (method === "bonifico") return "Bonifico";
  if (method === "contanti") return "Contanti";
  return "Altro";
}

export function CoursePaymentsPanel({
  courseId,
  actorMemberId,
}: {
  courseId: string;
  actorMemberId: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<CoursePaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listCoursePayments(supabase, courseId);
      setRows(list);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Impossibile caricare gli incassi.";
      setError(message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [courseId, supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSend(row: CoursePaymentRow) {
    setSendingId(row.paymentId);
    setError(null);
    setNotice(null);
    const result = await issueAndEmailReceiptCopy(
      supabase,
      row.paymentId,
      actorMemberId,
    );
    setSendingId(null);
    if (!result.success) {
      setError(result.errorMessage ?? "Impossibile inviare la ricevuta.");
      return;
    }
    setNotice(
      result.warnings?.length
        ? result.warnings.join(" ")
        : "Ricevuta inviata via email.",
    );
    await load();
  }

  return (
    <section className="rounded-xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-black/5">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">
        Incassi
      </h3>
      {error ? (
        <p className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}
      {loading ? (
        <p className="text-sm text-neutral-500">Caricamento…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-neutral-500">Nessun incasso registrato per questo corso.</p>
      ) : (
        <div className="overflow-x-auto max-w-full">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-neutral-500">
                <th className="px-2 py-2 font-medium">Allievo</th>
                <th className="px-2 py-2 font-medium">Importo</th>
                <th className="px-2 py-2 font-medium">Metodo</th>
                <th className="px-2 py-2 font-medium">Pagamento</th>
                <th className="px-2 py-2 font-medium">Emissione</th>
                <th className="px-2 py-2 font-medium">Lezioni</th>
                <th className="px-2 py-2 font-medium">Ricevuta</th>
                <th className="px-2 py-2 font-medium">Email</th>
                <th className="px-2 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.paymentId}
                  className="border-b border-neutral-100 align-top last:border-0"
                >
                  <td className="px-2 py-2 font-medium text-neutral-900">
                    {row.studentLabel}
                  </td>
                  <td className="px-2 py-2 text-neutral-900">
                    {formatEuro(row.amountEur)}
                    {row.allocatedEur < row.amountEur - 0.01 ? (
                      <span className="block text-xs text-neutral-500">
                        su corso {formatEuro(row.allocatedEur)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-2 py-2 text-neutral-700">
                    {paymentMethodLabel(row.method)}
                    {row.cro ? (
                      <span className="block text-xs text-neutral-500">
                        CRO {row.cro}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-2 py-2 text-neutral-700">
                    {row.paidOn
                      ? formatShortDate(row.paidOn)
                      : formatDateTimeIt(row.createdAt)}
                  </td>
                  <td className="px-2 py-2 text-neutral-700">
                    {row.receipt
                      ? formatShortDate(row.receipt.issuedOn)
                      : "—"}
                  </td>
                  <td className="px-2 py-2 text-neutral-700">
                    {row.lessonsCovered > 0 ? row.lessonsCovered : "—"}
                  </td>
                  <td className="px-2 py-2 text-neutral-700">
                    {row.receipt ? (
                      <span>
                        {row.receipt.code}
                        {row.note ? (
                          <span className="block max-w-[10rem] truncate text-xs text-neutral-500">
                            {row.note}
                          </span>
                        ) : null}
                      </span>
                    ) : (
                      "Da emettere"
                    )}
                  </td>
                  <td className="px-2 py-2 text-neutral-700">
                    {row.receipt?.emailedAt
                      ? formatDateTimeIt(row.receipt.emailedAt)
                      : "No"}
                  </td>
                  <td className="px-2 py-2">
                    <button
                      type="button"
                      disabled={sendingId === row.paymentId}
                      onClick={() => void handleSend(row)}
                      className="btn-brand rounded-lg px-2 py-1 text-xs font-medium disabled:opacity-50"
                    >
                      {sendingId === row.paymentId ? "…" : "Invia"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}